"""Geometry for the Etalase display-rack demonstration, dimensions in mm."""
import itertools
import json
import math
from pathlib import Path
import build123d as bd
from cad import model

ROOT=Path(__file__).resolve().parents[1]
ASSETS=ROOT/'dist/assets/bangku'
SHELVES=((160,290,-7),(407,257,5),(654,225,17))
RAILS=((267,113),(557,113))
STYLE={
 'rangka-kiri':('#d5ac77','x'), 'rangka-kanan':('#d5ac77','x'),
 'rak-bawah':('#d9b484','y'), 'rak-tengah':('#d9b484','y'), 'rak-atas':('#d9b484','y'),
 'palang-bawah':('#344b63','z'), 'palang-atas':('#344b63','z'),
}

def box(x,y,z,at):
    return bd.Pos(*at)*bd.Box(x,y,z)

def rounded_poly(points, size=20):
    result=[]
    for i,(x,y) in enumerate(points):
        def toward(other):
            dx,dy=other[0]-x,other[1]-y
            d=math.hypot(dx,dy)
            q=min(size,d*.36)/d
            return x+dx*q,y+dy*q
        a=toward(points[i-1]);b=toward(points[(i+1)%len(points)])
        for j in range(11):
            t=j/10;v=1-t
            result.append((v*v*a[0]+2*v*t*x+t*t*b[0],v*v*a[1]+2*v*t*y+t*t*b[1]))
    return result

def profile(x, polygon):
    pts=[(x,y,z) for y,z in polygon]
    return bd.Face(bd.Wire.make_polygon(pts,close=True))

def upright(x):
    outline=rounded_poly([(-165,0),(-147,313),(-125,610),(-93,806),(-62,842),(87,842),(126,815),(153,708),(164,0)],32)
    side=bd.extrude(profile(x-11,outline),22,dir=(1,0,0))
    def window(y,z,w,h,r):
        cut=bd.Plane(origin=(x-14,y,z),x_dir=(0,1,0),z_dir=(1,0,0))*bd.RectangleRounded(w,h,r)
        return bd.extrude(cut,28)
    side -= window(0,1,175,131,59)
    for y,z,w,h,r in ((-2,296,98,124,43),(7,521,94,108,42),(18,748,93,113,42)):
        side -= window(y,z,w,h,r)
    for z,depth,y in SHELVES:
        for off in (-.29,.28):
            side -= box(28,40.7,19.6,(x,y+depth*off,z))
    for z,y in RAILS:
        side -= box(28,16.7,32.7,(x,y,z))
    return side

def shelf(row):
    z,depth,y=row
    part=bd.Pos(0,y,z-9.5)*bd.extrude(bd.RectangleRounded(527.2,depth,15),19)
    for x in (-276,276):
        for off in (-.29,.28):
            part+=box(27,40,19,(x,y+depth*off,z))
    return part

def rail(row):
    z,y=row
    part=box(527.2,16,51,(0,y,z))
    for x in (-276,276):
        part+=box(27,16,32,(x,y,z))
    return part

def parts():
    items=[upright(-275),upright(275),*map(shelf,SHELVES),*map(rail,RAILS)]
    for item,(name,(color,axis)) in zip(items,STYLE.items()):
        item.color=color
        item.label=name
    return items

@model
def rak_display():
    return bd.Compound(children=parts())

def export(parts_):
    data=[]
    for p in parts_:
        v,f=p.tessellate(.35,.15)
        color,axis=STYLE[p.label]
        data.append({'id':p.label,'color':color,'axis':axis,'positions':[[round(q.X,3),round(q.Z,3),round(-q.Y,3)] for q in v],'triangles':[list(q) for q in f]})
    (ASSETS/'rak-parts.json').write_text(json.dumps(data,separators=(',',':'))+'\n')
    rak_display().export(ROOT/'Rak-Display-Demo.step')
    rak_display().export(ROOT/'Rak-Display-Demo.glb')

def verify(items):
    assert len(items)==7 and all(p.is_valid and len(p.solids())==1 for p in items)
    motions=json.loads((ROOT/'cad/rak-motion-samples.json').read_text())
    for k,positions in enumerate(motions):
        # Three.js XYZ to CAD XYZ; pairwise overlap tested through the whole scroll.
        for (i,p),(j,q) in itertools.combinations(enumerate(items),2):
            x,y,z=positions[i];u,v,w=positions[j]
            a=bd.Pos(x,-z,y)*p; b=bd.Pos(u,-w,v)*q
            if not all(getattr(a.bounding_box().min,d)<getattr(b.bounding_box().max,d) and getattr(b.bounding_box().min,d)<getattr(a.bounding_box().max,d) for d in ('X','Y','Z')):
                continue
            hit=a & b
            assert not hit or abs(hit.volume)<.02, (k,i,j,abs(hit.volume))
    print(f'PASS: 7 solids, {len(motions)} poses checked for solid overlap')

if __name__=='__main__':
    p=parts()
    export(p)
    verify(p)
