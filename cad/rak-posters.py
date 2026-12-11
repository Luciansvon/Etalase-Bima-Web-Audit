"""Render stills from the same parts and motion samples as the live Etalase."""
import bpy, json, math, os
from mathutils import Vector
from pathlib import Path

root=Path.cwd()
dst=root/'dist/assets/bangku'
data=json.loads((dst/'rak-parts.json').read_text())
moves=json.loads((root/'cad/rak-motion-samples.json').read_text())
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
sc=bpy.context.scene
sc.render.engine='CYCLES'
sc.cycles.samples=30
sc.cycles.use_denoising=False
sc.render.threads_mode='FIXED'
sc.render.threads=6
sc.render.film_transparent=True
sc.view_settings.view_transform='AgX'
sc.render.resolution_x=760
sc.render.resolution_y=660
sc.render.resolution_percentage=100
sc.render.image_settings.file_format='PNG'
sc.render.image_settings.color_mode='RGBA'
sc.world.use_nodes=True
sc.world.node_tree.nodes.get('Background').inputs[0].default_value=(.83,.9,1,1)
sc.world.node_tree.nodes.get('Background').inputs[1].default_value=.35

def coords(v):
    return Vector((v[0]/1000,-v[2]/1000,v[1]/1000))
def srgb(v):
    c=v/255
    return c/12.92 if c<.04045 else ((c+.055)/1.055)**2.4
def face_material(color,name,scale=None):
    m=bpy.data.materials.new(name);m.use_nodes=True
    tree=m.node_tree
    c=[srgb(int(color[i:i+2],16)) for i in (1,3,5)]
    p=tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*c,1)
    p.inputs['Roughness'].default_value=.76
    if scale:
        v=tree.nodes.new('ShaderNodeVectorMath');v.operation='MULTIPLY';v.inputs[1].default_value=scale
        tree.links.new(tree.nodes.new('ShaderNodeTexCoord').outputs['Object'],v.inputs[0])
        n=tree.nodes.new('ShaderNodeTexNoise');n.inputs['Scale'].default_value=1
        n.inputs['Detail'].default_value=2.4;tree.links.new(v.outputs[0],n.inputs['Vector'])
        r=tree.nodes.new('ShaderNodeValToRGB');tree.links.new(n.outputs['Fac'],r.inputs[0])
        r.color_ramp.elements[0].color=(*(i*.69 for i in c),1)
        r.color_ramp.elements[1].color=(*(i*1.2 for i in c),1)
        tree.links.new(r.outputs[0],p.inputs['Base Color'])
    return m
objects=[]
for p in data:
    mesh=bpy.data.meshes.new(p['id'])
    mesh.from_pydata([coords(v) for v in p['positions']],[],p['triangles']);mesh.update()
    ob=bpy.data.objects.new(p['id'],mesh);sc.collection.objects.link(ob)
    wood=not p['id'].startswith('palang')
    m=face_material(p['color'],p['id'],(4,92,55) if p['axis']=='y' else (70,135,5) if wood else None)
    mesh.materials.append(m)
    if wood:
        mesh.materials.append(face_material('#ab8256','Plywood edge',(56,87,16)))
        ax=2 if p['axis']=='y' else 0
        for f in mesh.polygons:
            if abs(f.normal[ax])<.75:f.material_index=1
    objects.append(ob)

def light(name,pos,target,power,size,color):
    d=bpy.data.lights.new(name,'AREA');d.energy=power;d.shape='DISK';d.size=size;d.color=color
    o=bpy.data.objects.new(name,d);sc.collection.objects.link(o);o.location=coords(pos)
    o.rotation_euler=(coords(target)-o.location).to_track_quat('-Z','Y').to_euler()
light('Key',[-850,1680,1020],[0,420,0],77,1.60,(1,.91,.79))
light('Rim',[1180,1150,-650],[0,510,0],57,1.45,(.83,.92,1))
light('Fill',[560,700,1140],[0,350,0],27,1.65,(1,.96,.88))
cd=bpy.data.cameras.new('Etalase Camera');cam=bpy.data.objects.new('Etalase Camera',cd)
sc.collection.objects.link(cam);sc.camera=cam;cd.type='ORTHO'
for k,name,eye,target,sz in [
    (0,'utuh',(1120,890,1780),(0,420,0),1.18),
    (20,'urai',(1080,860,1850),(0,420,0),1.39),
    (40,'detail',(860,620,610),(270,427,65),.62),
]:
    for o,d in zip(objects,moves[k]):o.location=coords(d)
    cam.location=coords(eye);cam.rotation_euler=(coords(target)-cam.location).to_track_quat('-Z','Y').to_euler();cd.ortho_scale=sz
    sc.render.filepath='/tmp/etalase-rak-'+name+'.png'
    bpy.ops.render.render(write_still=True)
