import bpy,bmesh,glob,os,json,numpy as np
from mathutils import Vector,Matrix
from PIL import Image
# navn: (fil, lengde i spillet, trekanter, breddefaktor, høydefaktor, antall farger)
S={'rifle':('AK47',1.32,620,1.75,1.2,6),'assault':('M4A1',1.34,1000,1.7,1.2,5),'smg':('Grease_Gun',.98,900,1.7,1.05,4),'lmg':('Suomi_KP',1.5,680,1.6,1.35,6),'shotgun':('Shotgun',1.36,420,1.9,1.35,5),'sniper':('Sniper',1.75,560,1.9,1.2,6),
 'mine':('AT_MINE',1.25,300,1,1,4),'frag':('FragGrenadeModel',.3,260,1,1,5),'molotov':('Molotov_Cocktail',.42,240,1.25,1,4),'flare':('FlareGun',.5,260,1.4,1,4),'c4':('C4',.5,220,1,1,5)}
out={}
def km(X0,w,k):
    m=X0.mean(1,keepdims=True); X=m+(X0-m)*4
    C=[np.average(X,0,w)]
    while len(C)<k: d=((X[:,None]-np.array(C)[None])**2).sum(2).min(1)*np.sqrt(w); C.append(X[d.argmax()])
    C=np.array(C)
    for _ in range(25):
        a=((X[:,None]-C[None])**2).sum(2).argmin(1); C=np.array([np.average(X[a==i],0,w[a==i]) if (a==i).any() else C[i] for i in range(k)])
    m=C.mean(1,keepdims=True); C2=C.copy(); C=C2; r=m+(C-m)/4
    return r,((X[:,None]-C[None])**2).sum(2).argmin(1)
def lift(c):
    c=(np.clip(c,0,255)/255); m=c.mean(-1,keepdims=True); sat=(c.max(-1,keepdims=True)-c.min(-1,keepdims=True)); c=np.where(sat<.05,(.13+m*.78)*np.array([.93,1,1.08]),np.clip((m**.62)+(c-m)*1.9,0,1)); return np.clip(c,0,1)
for n,(fn,L,goal,wx,wy,nc) in S.items():
    f=glob.glob(f'ut2/*/*/{fn}.fbx')[0] if fn!='Molotov_Cocktail' else glob.glob('ut2/*/*/Molotov*.fbx')[0]; d=os.path.dirname(f); pn=glob.glob(glob.escape(d)+'/*.png')
    def pic(k):
        b=[p for p in pn if k in os.path.basename(p)]; return np.asarray(Image.open(b[0]).convert('RGB').resize((1024,1024),Image.BOX)).astype(float)
    full=pic('Base_Color') if fn!='Molotov_Cocktail' else None
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=f)
    ms=[o for o in bpy.data.objects if o.type=='MESH']
    for o in ms:
        o.data=o.data.copy(); o.data.transform(o.matrix_world); bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.0002); bm.to_mesh(o.data); bm.free()
    for o in ms: o.parent=None; o.matrix_world=Matrix()
    tr=next((o for o in ms if 'Trigger' in o.name),None)
    allc=np.array([v.co[:] for o in ms for v in o.data.vertices]); mags=[o for o in ms if o.name.startswith(('Magazine','Clip')) and o.name!='MagazineRelease']; rest=[o for o in ms if o not in mags]
    body=np.array([v.co[:] for o in rest for v in o.data.vertices])
    gun=tr is not None
    if gun:
        tc=np.array([v.co[:] for v in tr.data.vertices]).mean(0); k=L/(body[:,1].max()-body[:,1].min())
        fwd=1 if abs(body[:,1].max()-tc[1])>abs(body[:,1].min()-tc[1]) else -1
        # grepet ligger litt bak avtrekkeren
        org=tc+np.array([0,-fwd*.075*(body[:,1].max()-body[:,1].min())/1.0*.6,0])
        if n=='sniper' and mags: # flyttes opp i kolben, foran avtrekkeren
            mc=np.array([v.co[:] for v in mags[0].data.vertices]); mv=Vector((0,tc[1]+fwd*.13-mc[:,1].mean(),tc[2]+.055-mc[:,2].max()))
            print('sniper mag',mc.min(0),mc.max(0),tc,fwd); mags[0].data.transform(Matrix.Translation(mv))
    else:
        c=(allc.max(0)+allc.min(0))/2; org=c.copy(); org[2]=allc[:,2].min() if n in('mine','c4') else c[2]; k=L/(allc.max(0)-allc.min(0)).max(); fwd=1; wy=wy
    tot=sum(len(p.vertices)-2 for o in ms for p in o.data.polygons)
    parts=[]
    for gi,grp in enumerate([rest,mags]):
        T=[];U=[]
        for o in grp:
            o.data.calc_loop_triangles(); t=len(o.data.loop_triangles); g=max(12,goal*t/tot*(1.2 if gi else 1))
            if g<t: q=o.modifiers.new('d','DECIMATE'); q.ratio=min(1,g/t)
            me=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); me.calc_loop_triangles(); uv=me.uv_layers.active.data; V=np.array([v.co[:] for v in me.vertices])
            tx=full if full is not None else (np.full((1024,1024,3),[70,110,60.]) if o.name=='Bottle' else np.full((1024,1024,3),[225,205,170.]) if o.name=='Fabric' else np.full((1024,1024,3),[200,120,40.]))
            for lt in me.loop_triangles:
                p=V[list(lt.vertices)]; c=np.array([uv[i].uv[:] for i in lt.loops]); w=np.vstack([c.mean(0),*(c*.6+c.mean(0)*.4)])%1
                px=tx[np.clip(((1-w[:,1])*1023).astype(int),0,1023),np.clip((w[:,0]*1023).astype(int),0,1023)]
                T.append(p); U.append(np.median(px,0))
        if T: parts.append((np.array(T),np.array(U)))
    # Blender (x, y fram, z opp) -> spillet (x, y opp, z fram)
    W=np.vstack([p[1] for p in parts]); ar=np.concatenate([np.linalg.norm(np.cross(p[0][:,1]-p[0][:,0],p[0][:,2]-p[0][:,0]),axis=1) for p in parts]); C,a=km(W,ar+1e-9,nc); pal=['#%02x%02x%02x'%tuple(int(q*255) for q in c) for c in lift(C)]
    res=[];i=0
    for T,U in parts:
        q=(T-org)*k; 
        if gun: g=np.stack([-q[...,0]*wx*fwd,q[...,2]*wy,q[...,1]*fwd],-1)   # speiles ikke: rotasjon om opp-aksen
        else: g=np.stack([-q[...,0]*wx,q[...,2]*wy,q[...,1]],-1)
        res.append((np.round(g*2000).astype(int),a[i:i+len(T)])); i+=len(T)
    out[n]={'pal':pal,'parts':[{'p':t.reshape(-1).tolist(),'c':c.tolist()} for t,c in res]}
    al=np.vstack([t.reshape(-1,3) for t,_ in res])/2000; print('@',n,[len(c) for _,c in res],'min',al.min(0).round(2),'max',al.max(0).round(2),pal)
json.dump(out,open('bake.json','w'))

import base64
o=["/** Ferdig forenklede modeller fra pakken «Guns & Explosives» (CC0). Laget av tools/bake_guns.py. Mål i 1/2000 meter. */","export interface Baked { pal: string[]; parts: { p: string; c: string }[] }","export const BAKED: Record<string, Baked> = {"]
for n,g in out.items(): o.append(f"  {n}: "+json.dumps({'pal':g['pal'],'parts':[{'p':base64.b64encode(np.array(q['p'],'<i2').tobytes()).decode(),'c':base64.b64encode(np.array(q['c'],'u1').tobytes()).decode()} for q in g['parts']]})+",")
o.append("};"); open('/root/dino/src/client/baked.ts','w').write("\n".join(o)+"\n")
