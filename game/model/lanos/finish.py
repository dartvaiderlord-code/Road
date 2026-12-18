"""Generate original analytic paint, soil, water-streak and roughness fields.
No input photographs or source textures are read. The fields are projected
onto three UV bands, then encoded as standard JPEGs inside the binary glTF.
"""
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from io import BytesIO
from PIL import Image

def paint_uv(points, band):
    x,y,z = np.asarray(points,dtype=float).T
    if band == 'side':
        u=.5+z/3.6
        v=(1.03-y)/.99
    elif band == 'end':
        # Ease the UV into the wrap instead of stretching the last texels
        # along each bumper corner. The plate recess remains undistorted.
        corner=np.clip((np.abs(x)-.54)/.224,0,1)
        bend=(1.847-np.abs(z))*np.sign(x)*.291
        u=np.where(z>0,.75,.25)+(x+corner*corner*bend)/3.57
        v=1+(1.03-y)/.99
    else:
        u=.5+z/4.55
        v=2.5+x/1.82
    return np.column_stack((u, v*341/1024))

def jpeg(a,quality):
    stream=BytesIO()
    pix=np.clip(a+.5,0,255).astype(np.uint8)
    Image.fromarray(pix).save(stream,format='JPEG',quality=quality,subsampling=0,optimize=True)
    return stream.getvalue()

def wheel_spray(band,ix,iy):
    """Elliptical thrown flecks forming a fan in each wheel's wake."""
    h,w=ix.shape
    rng=np.random.default_rng(1448+band)
    out=np.zeros_like(ix)
    def splat(u,v,width,height,lean,amp):
        if not (0<u<w and 0<v<h):return
        rx=int(1.7*width+abs(lean*height)+2)
        ry=int(1.6*height+2)
        x=int(u);y=int(v)
        part=(slice(max(y-ry,0),min(y+ry+1,h)),slice(max(x-rx,0),min(x+rx+1,w)))
        dx=ix[part]-u;dy=iy[part]-v
        rr=((dx+dy*lean)/width)**2+(dy/height)**2
        q=np.maximum(0.,np.minimum(1.,1.62-rr))
        out[part]=np.maximum(out[part],q*amp)
    if band==0:
        for axle in [-1.26,1.26]:
            for i in range(1200):
                a=rng.uniform(-.26,3.35)
                r=.333+rng.exponential(.039)
                x=axle+r*np.cos(a);y=.29+r*np.sin(a)
                if y>.786:continue
                size=rng.uniform(.27,1.26)+rng.exponential(.31)
                splat((x/3.6+.5)*w,(1.03-y)*h/.99,size*1.25,size*.77,.6*np.cos(a),rng.uniform(.4,.99))
            for i in range(800):
                dx=.287+rng.exponential(.278)
                x=axle+dx
                y=.183+dx*rng.uniform(.017,.441)+rng.uniform(-.035,.035)
                if y>.729:continue
                size=rng.uniform(.3,1.21)
                splat((x/3.6+.5)*w,(1.03-y)*h/.99,size*rng.uniform(1.25,2.1),size*.86,rng.uniform(1.,2.4),rng.uniform(.37,.84))
    elif band==1:
        for i in range(3000):
            u=rng.uniform(.014,.988)
            v=.181+rng.exponential(.103)
            if v>.558:continue
            size=rng.uniform(.32,.937)+rng.exponential(.34)
            splat(u*w,(1.03-v)*h/.99,size*1.37,size,rng.uniform(-.45,.45),rng.uniform(.28,.99))
    return out

def material_fields(w=2048,h=341):
    rng=np.random.default_rng(7231)
    iy,ix=np.indices((h,w),dtype=np.float32)
    U=ix/w
    def noise(sx,sy=None):
        sy=sy or sx
        shape=(int(h/sy)+4,int(w/sx)+4)
        g=rng.standard_normal(shape,dtype=np.float32)
        return map_coordinates(g,[iy/sy+1,ix/sx+1],order=1)
    def sat(p):
        return np.clip(p,0,1)
    def gauss(p):
        return np.exp(-p*p)
    base=[]; rough=[]; normals=[]
    for band in range(3):
        y=1.03-iy/h*.99
        grain=noise(1)
        splatter=noise(2.4)
        burst=noise(5.3)
        mask=.64*noise(17,9)+.32*noise(7,4)+.44*noise(47,29)
        streaks=noise(1.4,32)*.47+noise(4,51)*.49+noise(2.7,119)*.38
        streaks=gaussian_filter(streaks,(1.5,.52))
        edge=noise(47,19)+noise(9,8)*.51+noise(3)*.33
        if band==0:
            z=3.6*(U-.5)
            r=np.hypot(abs(z)-1.26,y-.29)
            above=np.maximum(y-.201,0)
            side_dust=.65*np.exp(-above*5.45)
            # Directional fan trailing each tyre and wet flecks caught by the arch lip
            rearward=0
            for axle in [-1.26,1.26]:
                dz=z-axle
                fan=gauss((y-.214-.235*dz)/.168)*np.exp(-np.maximum(dz,0)*2.65)*sat(dz*22)
                rearward+=1.17*fan
            rim=.56*gauss((r-.339-.009*edge)/.042)
            dirt=side_dust+rim+rearward
            cavity=.16*gauss((r-.339)/.005)
            cavity+=.21*gauss((z+.137)/.091)*gauss((y-.746)/.044)
            cavity+=.21*gauss((z-.774)/.091)*gauss((y-.763)/.044)
            cavity+=.025*gauss((y-.515-.018*z)/.061)
            tracks=.17*streaks*sat((.718-y)*4)
        elif band==1:
            x=np.where(U<.5,U-.25,U-.75)*3.57
            rear=U>.50
            dirt=(.33+.36*sat((abs(x)-.42)*2.45))*np.exp(-np.maximum(y-.218,0)*5.1)
            dirt+=.124*rear*gauss((y-.579)/.158)
            dirt+=.092*gauss((y-.489+edge*.008)/.034)
            dirt+=.035*gauss((y-.739)/.13)
            cavity=.17*gauss((y-.511)/.011)+.053*gauss((y-.234)/.011)
            cavity+=rear*(.29*gauss((y-.742)/.031)*gauss(x/.308)+.145*gauss((y-.551)/.021)*gauss(x/.29))
            cavity+=.18*gauss((y-.678)/.075)*gauss((abs(x)-.27)/.021)
            cavity+=.06*gauss((abs(x)-.63)/.11)*gauss((y-.577)/.079)
            tracks=.29*streaks*sat((.812-y)*3.2)
        else:
            dirt=np.full_like(y,.025)
            ztop=(U-.5)*4.55
            xx=(iy/h-.5)*1.82
            cavity=.139*gauss((ztop-1.482+.136*(xx/.814)**2)/.048)
            cavity+=.124*gauss((ztop+1.141-.186*(xx/.814)**2)/.053)
            tracks=.048*noise(22,2)
        mud_fleck=sat((.26*grain+.39*splatter+.28*burst+.11*mask-1.05)*5.2)
        broad=sat(dirt*(.53+.27*mask+.21*streaks+.22*edge))
        mud=sat(broad+sat(mud_fleck*dirt*3.06)+.19*sat(tracks))
        spray=wheel_spray(band,ix,iy)
        mud=1-(1-mud*.68)*(1-spray*.85)
        water=sat((noise(1.48)+noise(3.2)*.24-1.57)*4.7)
        water=gaussian_filter(water,.50)
        # Clearcoated base, lightly mottled metallic flakes, dried clay over the top.
        sparkling=grain*1.38+streaks*1.25+edge*.68
        basecoat=np.array([251.,251.,251.],np.float32)+sparkling[...,None]
        clay=np.array([159.,139.,119.],np.float32)+(mask*9+grain*5+spray*13)[...,None]
        coat=basecoat*(1-mud[...,None])+clay*mud[...,None]
        coat*=(1-cavity-mud*.08-water*.046)[...,None]
        mr=np.stack((np.full_like(y,240),255*sat(.23+mud*.56+mask*.017+grain*.022-water*.082),255*sat(.58-mud*.49+grain*.015)),axis=2)
        relief=water*1.18+mud*.73+spray*.87+burst*.027+grain*.036+edge*.029
        dy,dx=np.gradient(relief)
        normal=np.stack((-dx,dy,np.ones_like(dy)),axis=2)
        normal*=1/np.linalg.norm(normal,axis=2,keepdims=True)
        base.append(coat);rough.append(mr);normals.append((normal+1)*127.5)
    return [jpeg(np.concatenate(a+[a[-1][-1:]]),q) for a,q in [(base,87),(rough,77),(normals,81)]]

def install_finish(root,buffer,material):
    root['textures']=[];root['images']=[]
    for name,pixels in zip(['Neutral silver and road film','Roughness and metallic','Rain and clay relief'],material_fields()):
        while len(buffer)%4:buffer.append(0)
        view=len(root['bufferViews'])
        root['bufferViews'].append({'buffer':0,'byteOffset':len(buffer),'byteLength':len(pixels)})
        root['textures'].append({'source':len(root['images'])})
        root['images'].append({'name':name,'mimeType':'image/jpeg','bufferView':view})
        buffer.extend(pixels)
        print(name,len(pixels))
    pbr=material['pbrMetallicRoughness']
    pbr.update(baseColorFactor=[*[(v/255.)**2.2 for v in (214,203,182)],1],roughnessFactor=1,metallicFactor=1,
               baseColorTexture={'index':0},metallicRoughnessTexture={'index':1})
    material['normalTexture']={'index':2,'scale':.22}

def surface_tangents(p,uv,tri,n):
    a,b,c=p[tri].transpose((1,0,2))
    ua,ub,uc=uv[tri].transpose((1,0,2))
    uv1,uv2=ub-ua,uc-ua
    det=uv1[:,0]*uv2[:,1]-uv1[:,1]*uv2[:,0]
    inv=np.sign(det)[:,None]
    t=((b-a)*uv2[:,1,None]-(c-a)*uv1[:,1,None])*inv
    b=((c-a)*uv1[:,0,None]-(b-a)*uv2[:,0,None])*inv
    vt=np.zeros_like(n);vb=np.zeros_like(n)
    for idx in tri.T:
        np.add.at(vt,idx,t)
        np.add.at(vb,idx,b)
    vt-=n*(vt*n).sum(axis=1,keepdims=True)
    eps=np.linalg.norm(vt,axis=1)<1e-14
    vt[eps]=np.cross(n[eps],np.eye(3)[np.argmin(abs(n[eps]),axis=1)])
    vt/=np.linalg.norm(vt,axis=1,keepdims=True)
    flip=np.where((np.cross(n,vt)*vb).sum(axis=1)<0,-1.,1.)
    return np.column_stack((vt,flip))

def lamp_atlas(root,buffer,materials):
    # Shared micro-prisms for reflector, bulb, brake and marker lenses.
    y,x=(np.indices((256,256),dtype=np.float32)-127.5)/127.5
    rr=np.hypot(x,y)
    phi=np.arctan2(y,x)
    reflective=(.52+.22*np.cos(33*x+1.6*y)+.15*np.cos(79*y)+.11*np.sin(77*x-2*y))
    radial=.5+.5*np.cos(18*np.pi*rr+np.sin(8*phi))
    prism=.51*reflective+.32*radial+.17*np.cos(23*phi)**2
    intensity=(.23+.46*prism+.32*np.exp(-4.3*rr*rr)+.29*np.exp(-43*rr*rr))
    intensity*=np.where(np.mod(y*10+.08,1)<.074,.44,1)
    intensity*=np.where(np.mod(x*14+.06,1)<.056,.74,1)
    pixels=jpeg(np.repeat((intensity*255.)[:,:,None],3,axis=2),94)
    while len(buffer)%4:buffer.append(0)
    view=len(root['bufferViews'])
    root['bufferViews'].append({'buffer':0,'byteOffset':len(buffer),'byteLength':len(pixels)})
    n=len(root['textures'])
    root['textures'].append({'source':len(root['images'])})
    root['images'].append({'name':'Prismatic optics','mimeType':'image/jpeg','bufferView':view})
    buffer.extend(pixels)
    for m in materials:
        m['emissiveTexture']={'index':n}
        m['pbrMetallicRoughness']['baseColorTexture']={'index':n}

def rear_atlas(root,buffer,materials):
    # Fluted reflector grooves and the much narrower filament hot spot use
    # separate maps so an unlit lens does not lose its facets in daylight.
    y,x=(np.indices((512,512),dtype=np.float32)-255.5)/255.5
    rr=np.hypot(x,y)
    phi=np.arctan2(y,x)
    gauss=lambda z:np.exp(-z*z)
    stripe=lambda t,f:np.mod(t*f,1)-.5
    a=stripe(y,13);b=stripe(x,12)
    groove=np.where(abs(a)>.428,.45,1.)*np.where(abs(b)>.43,.66,1.)
    bowl=.54+.17*np.cos(rr*44+np.cos(phi*4))+.09*np.sin(phi*22+rr*9)
    prism=.12*np.sin(16*a)*np.cos(8*b)+.13*np.cos(5*phi+.8)+.072*np.cos(90*rr+4*a)
    light=.73*gauss((rr-.48)/.225)+.19*gauss(rr/.19)+.13*gauss((rr-.78)/.12)
    facet=.88+.16*np.cos(5.5*b+3.16*a)+.11*np.sin(7.7*a-2.2*b)
    edge=.78+.22*gauss(rr/.98)
    base=np.clip((.36+bowl*.66+prism+.16*light)*groove*facet*edge,0,1)
    hot=np.clip((.10+1.2*light+.20*np.cos(phi*8)*gauss(rr/.62)+.82*gauss(rr/.14)+.13*prism)*groove,0,1)
    for idx,src in enumerate([base,hot]):
        pixels=jpeg(np.repeat((src*255.)[:,:,None],3,axis=2),91)
        while len(buffer)%4:buffer.append(0)
        view=len(root['bufferViews'])
        root['bufferViews'].append({'buffer':0,'byteOffset':len(buffer),'byteLength':len(pixels)})
        n=len(root['textures'])
        root['textures'].append({'source':len(root['images'])})
        root['images'].append({'name':['Reflector facets','Incandescent distribution'][idx],'mimeType':'image/jpeg','bufferView':view})
        buffer.extend(pixels)
        for m in materials:
            if idx:m['emissiveTexture']={'index':n}
            else:m['pbrMetallicRoughness']['baseColorTexture']={'index':n}
