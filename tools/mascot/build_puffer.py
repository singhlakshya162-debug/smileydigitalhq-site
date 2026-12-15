# Builds the Smiley Digital pufferfish mascot and exports assets/puffer.glb.
# Usage (Blender's Python module, bpy 5.3): python build_puffer.py -- <outdir>
# Blender axes: Z up, -Y is the face (exports as +Z in three.js).
import bpy, bmesh, math, sys
from mathutils import Vector, Matrix
OUT = sys.argv[sys.argv.index('--')+1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene; R = 0.5

def lin(h):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return [(x/12.92 if x<=0.04045 else ((x+0.055)/1.055)**2.4) for x in c]
def mat(name, hexcol, rough=0.45, coat=0.3, emit=0.0):
    m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=(*lin(hexcol),1); b.inputs['Roughness'].default_value=rough
    b.inputs['Coat Weight'].default_value=coat
    if emit: b.inputs['Emission Color'].default_value=(*lin(hexcol),1); b.inputs['Emission Strength'].default_value=emit
    return m
YEL=mat('Body','#f6c945',0.4,0.35); INK=mat('Ink','#0b3d63',0.25,0.6); SHINE=mat('Shine','#ffffff',0.2,0,0.6)
FIN=mat('Fin','#eaf6ff',0.45,0.2); BLUSH=mat('Blush','#f29a52',0.5,0)
root=bpy.data.objects.new('Smiley',None); scn.collection.objects.link(root)

def obj_from_bm(name,bm,m,parent=root,smooth=True):
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o=bpy.data.objects.new(name,me); scn.collection.objects.link(o)
    if isinstance(m,list):
        for mm in m: o.data.materials.append(mm)
    else: o.data.materials.append(m)
    if smooth:
        for p in o.data.polygons: p.use_smooth=True
    o.parent=parent; return o
def sphere_bm(r=1.0,seg=48,ring=24):
    bm=bmesh.new(); bmesh.ops.create_uvsphere(bm,u_segments=seg,v_segments=ring,radius=r); return bm
def ellipsoid(name,r,scale,m,seg=32,ring=16,parent=root):
    bm=sphere_bm(r,seg,ring); bmesh.ops.scale(bm,vec=scale,verts=bm.verts); return obj_from_bm(name,bm,m,parent)
def subsurf(o,l=1):
    md=o.modifiers.new('s','SUBSURF'); md.levels=l; md.render_levels=l
def surf(x,z,out=0.0,dz=0.0):
    z=z+dz; y=-math.sqrt(max(R*R-x*x-z*z,0)); return Vector((x,y,z)).normalized()*(R+out)
def stick(o,x,z,out,dz=0.0):
    p=surf(x,z,out,dz); o.location=p; o.rotation_mode='QUATERNION'; o.rotation_quaternion=(-p).normalized().to_track_quat('-Y','Z')

def face(dz=0.0, blush=BLUSH, s=1.0):
    for sd,nm in ((-1,'L'),(1,'R')):
        e=ellipsoid('Eye'+nm,0.072*s,(0.82,0.42,1.25),INK,24,12); stick(e,0.165*s*sd,0.085*s,-0.012,dz)
        h=ellipsoid('Shine'+nm,0.021*s,(1,0.6,1),SHINE,12,8); stick(h,(0.165*sd-0.022)*s,0.125*s,0.012,dz)
        b=ellipsoid('Blush'+nm,0.06*s,(1.15,0.18,0.62),blush,20,10); stick(b,0.285*s*sd,-0.075*s,-0.004,dz)
    pts=[]
    for i in range(24):
        t=-1+2*i/23; pts.append(surf(0.205*t*s,(-0.045-0.095*(1-t*t))*s,0.004,dz))
    tube('Smile',pts,0.024*s,INK)

def tube(name,pts,radius,m,radii=None,parent=root,res=6):
    cu=bpy.data.curves.new(name+'C','CURVE'); cu.dimensions='3D'; cu.bevel_depth=radius; cu.bevel_resolution=res; cu.use_fill_caps=True
    sp=cu.splines.new('POLY'); sp.points.add(len(pts)-1)
    for i,p in enumerate(pts):
        sp.points[i].co=(*p,1)
        if radii: sp.points[i].radius=radii[i]
    o=bpy.data.objects.new(name,cu); scn.collection.objects.link(o)
    bpy.context.view_layer.objects.active=o
    for x in scn.objects: x.select_set(False)
    o.select_set(True); bpy.ops.object.convert(target='MESH'); o=bpy.context.active_object
    o.data.materials.append(m)
    for p in o.data.polygons: p.use_smooth=True
    o.parent=parent; return o

def fin(name,length,width,thick,pivot,rot,m=FIN,parent=root):
    bm=sphere_bm(1,32,16); o=obj_from_bm(name,bm,m,parent)
    o.data.transform(Matrix.Diagonal((length,thick,width,1))); o.data.transform(Matrix.Translation((length*0.92,0,0)))
    o.location=pivot; o.rotation_mode='XYZ'; o.rotation_euler=rot; return o
def empty(name,loc,parent=root):
    e=bpy.data.objects.new(name,None); scn.collection.objects.link(e); e.location=loc; e.parent=parent; return e
def stretch_back(bm,k,taper=0.0,front=1.0):
    for v in bm.verts:
        if v.co.y>0:
            t=v.co.y/R; v.co.y*=k; f=1-taper*t; v.co.x*=f; v.co.z*=f
        else: v.co.y*=front
rad=math.radians


# ---------------- the puffer ----------------
o=obj_from_bm('Body',sphere_bm(R),YEL); subsurf(o)
face()
bm=bmesh.new(); n=90; ga=math.pi*(3-math.sqrt(5))
for i in range(n):
    zz=1-2*(i+0.5)/n; rr=math.sqrt(1-zz*zz); th=ga*i; d=Vector((math.cos(th)*rr,math.sin(th)*rr,zz))
    if d.y<-0.35 and d.z>-0.75: continue   # keep the face clear
    q=d.to_track_quat('Z','Y').to_matrix().to_4x4()
    M=Matrix.Translation(d*(R+0.035))@q
    bmesh.ops.create_cone(bm,cap_ends=True,segments=10,radius1=0.034,radius2=0.0,depth=0.1,matrix=M)
obj_from_bm('Spikes',bm,mat('Spike','#fff3cf',0.5,0.2))
fin('FinL',0.15,0.09,0.03,(-0.46,0.05,-0.08),(0,rad(-20),rad(205)))
fin('FinR',0.15,0.09,0.03,(0.46,0.05,-0.08),(0,rad(20),rad(-25)))
t=empty('Tail',(0,0.5,0))
for nm,a in (('TailUp',30),('TailDown',-30)): fin(nm,0.17,0.085,0.022,(0,0,0),(0,rad(-a),rad(90)),parent=t)

for x in scn.objects: x.select_set(True)
bpy.ops.export_scene.gltf(filepath=f'{OUT}/puffer.glb',export_format='GLB',export_apply=True,export_yup=True,export_animations=False)
print('wrote', f'{OUT}/puffer.glb')
