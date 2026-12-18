"""Vector signs, worn asphalt, painted steel and contact shadows for the fuel stop."""
import numpy as np,random,math,io
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,ImageFilter
from functools import lru_cache
from scipy.ndimage import map_coordinates,gaussian_filter
FONT=Path('/usr/share/fonts/truetype/dejavu')
@lru_cache(None)
def font(size,style='Condensed-Bold'):
    return ImageFont.truetype(str(FONT/('DejaVuSans'+style+'.ttf')),size)
def jpeg(a,q):
    b=io.BytesIO()
    Image.fromarray(np.uint8(np.clip(a,0,255))).save(b,'JPEG',quality=q,subsampling=0,optimize=True)
    return b.getvalue()
def field(w,h,seed):
    rng=np.random.default_rng(seed)
    y,x=np.indices((h,w),dtype='f')
    def grain(s=1,t=None,wrap=False):
        if s==1 and t is None:return rng.standard_normal((h,w),dtype='f')
        u=max(2,round(w/s));v=max(2,round(h/(t or s)))
        return map_coordinates(rng.standard_normal((v,u),dtype='f'),[y*v/h,x*u/w],order=1,mode='grid-wrap')
    return x,y,grain
def sat(a):return np.clip(a,0,1)
def surface():
    x,y,f=field(512,512,619)
    drip=np.maximum(0,(f(2,105)*.84+f(6,84)*.48+f(1,11)*.33+f(17,45)*.38)-.46)
    mottled=242+f(73)*4+f(24)*4+f(4)*3+f()*5-12*drip
    pit=sat((f(3)*.65+f()*.46+f(16,54)*.19-2.)*4)
    paint=np.stack([mottled-pit*44,mottled-1-pit*69,mottled-3-pit*77],axis=2)
    return jpeg(paint,83)
def yard():
    w=1536;h=1000
    x,y,f=field(w,h,4457)
    X=(x/w-.5)*25.9;Z=(y/h-.5)*16.9
    rng=random.Random(1513)
    v=103+f(160)*5+f(61)*3+f(16)*3+f(4)*4+f()*8
    for z in [-1.4,3.8]:
        for dx in [-.81,.81]:
            track=Z-z-dx-.044*np.sin(X*1.04)-np.maximum(0,abs(X)-6.1)**2*.122
            v-=10*np.exp(-np.square(track/.155))+5*np.exp(-np.square(track/.41))
    crack=Image.new('L',(w,h));dc=ImageDraw.Draw(crack)
    mark=Image.new('L',(w,h));dm=ImageDraw.Draw(mark)
    def pt(x,z):return ((x/25.9+.5)*w,(z/16.9+.5)*h)
    for i in range(63):
        a,b=rng.uniform(-13,13),rng.uniform(-8,8)
        ang=rng.uniform(0,6.28)
        pts=[pt(a,b)]
        for j in range(rng.randint(9,43)):
            a+=.071*math.sin(ang)+rng.uniform(-.05,.05)
            b+=.071*math.cos(ang)+rng.uniform(-.05,.05)
            ang+=rng.uniform(-.719,.719)
            pts.append(pt(a,b))
        dc.line(pts,rng.randint(16,42),rng.choice([1,1,1,2]))
    for x0 in [-2.83,3.8]:
        for z0 in [-.02,2.32]:
            dm.line([pt(x0-2.1,z0),pt(x0+2.1,z0)],188,5)
            for i in range(9):
                a=x0+rng.uniform(-1.6,1.6);b=z0+rng.uniform(-.6,.6)
                r=rng.uniform(.09,.6)
                v-=rng.uniform(4,27)*np.exp(-(((X-a)/r)**2+((Z-b)/(r*.6))**2))
    for a in [5.82,8.52,11.22]:
        dm.line([pt(a,-7.3),pt(a,-2.62)],202,6)
    for a,b in [(-9.2,3.8),(9.05,3.8),(.42,6.12)]:
        dm.polygon([pt(a+q,b+r) for q,r in [(-.93,-.117),(.28,-.117),(.28,-.46),(1.05,0),(.28,.46),(.28,.117),(-.93,.117)]],182)
    worn=(np.asarray(mark)/255.)*sat(.79+.22*f(12)+.19*f()+.19*f(4))
    v=v-np.asarray(crack)+worn*155
    q=np.stack([v*.994,v*.974,v*.943],axis=2)
    # Shadows close to the joined base remain visible without dynamic shadows.
    def ao(a,b,rx,rz,r,depth):
        nonlocal q
        d=np.hypot(np.maximum(0,abs(X-a)-rx),np.maximum(0,abs(Z-b)-rz))
        q*=1-depth*np.exp(-d[:,:,None]/r)
    ao(.48,1.15,5.25,2.07,1.7,.186)
    for a in [-2.83,3.8]:
        ao(a,1.15,2,.503,.21,.53);ao(a,1.15,1.81,.419,.53,.26)
    ao(-1.9,-6.04,5.59,2.09,.36,.62)
    ao(-10.89,6.1,.677,.44,.28,.52)
    ao(-9.18,-5.7,.75,.66,.28,.55)
    ao(4.102,-5.89,.455,1.27,.45,.56)
    return jpeg(np.array(Image.fromarray(np.uint8(np.clip(q,0,255))).resize((2048,1024),Image.Resampling.BILINEAR)),79)
navy='#103b58';blue='#145a79';gold='#ffc343';orange='#e0641b';snow='#f4f3df';ink='#131e23'
def atlas():
    img=Image.new('RGB',(2048,1024),navy)
    rects={}
    def sign(name,x,y,w,h,bg=navy):
        nonlocal page,dr
        rects[name]=[(x+2)/2048,(y+2)/1024,(x+w-2)/2048,(y+h-2)/1024]
        page=Image.new('RGB',(w,h),bg);dr=ImageDraw.Draw(page)
        return lambda:img.paste(page,(x,y))
    def txt(x,y,text,size,fill=snow,style='Condensed-Bold',anchor='mm'):
        dr.text((x,y),text,font=font(size,style),fill=fill,anchor=anchor)
    def logo(x,y,s):
        for j,col in enumerate([orange,gold,snow]):
            dr.polygon([(x+(i+j*.25)*s,y+k*s) for i,k in [(0,0),(.215,0),(.501,.455),(.231,.929),(.014,.929),(.271,.455)]],col)
    page=dr=None
    ok=sign('brand',0,0,1024,176)
    logo(33,22,144);txt(601,85,'ВЕКТОР',151,snow,'Condensed-BoldOblique');ok()
    ok=sign('shop',0,178,1024,148)
    txt(513,71,'МАГАЗИН   •   КАССА',85);ok()
    ok=sign('display',0,328,570,336,'#e1ddc2')
    for j,(label,amount) in enumerate([('СУММА','0000.00'),('ЛИТРЫ',' 000.00'),('ЦЕНА','  45.90')]):
        v=61+j*108
        dr.rounded_rectangle((202,v-44,552,v+39),6,'#233a35')
        txt(20,v,label,39,ink,anchor='lm')
        txt(378,v,amount,57,'#c7dfab','Mono-Bold')
    ok()
    ok=sign('price',1030,0,490,1024,snow)
    dr.rectangle((0,0,490,244),navy)
    logo(140,12,164);txt(245,193,'ВЕКТОР',59,snow,'Condensed-BoldOblique')
    dr.rectangle((0,240,490,262),orange)
    for j,(a,b,c) in enumerate([('95','48.90','#0d806e'),('92','45.90','#3365a8'),('ДТ','49.80','#c95625')]):
        v=354+j*158
        dr.rectangle((25,v-65,164,v+67),c)
        dr.rectangle((166,v-65,465,v+67),ink)
        txt(95,v,a,71)
        txt(315,v,b,80,gold,'Condensed')
    dr.rectangle((0,769,490,1024),navy)
    txt(245,833,'24 ЧАСА',71);txt(245,948,'КОФЕ  •  МАРКЕТ',44,gold);ok()
    for i,text in enumerate(['95','92','ДТ']):
        ok=sign(text,588,332+i*109,199,102,['#07826e','#2667a7','#c05620'][i])
        txt(100,50,text,77);ok()
    for i in range(1,5):
        ok=sign(str(i),812+(i-1)%2*106,335+(i-1)//2*145,100,139)
        txt(50,67,str(i),108,gold);ok()
    ok=sign('warning',0,680,550,145,snow)
    dr.rectangle((4,4,544,140),outline='#962f21',width=7)
    txt(276,72,'НЕ КУРИТЬ',68,'#b52f1e');ok()
    ok=sign('pricebar',0,833,550,179,navy)
    txt(276,87,'24 ЧАСА',102,gold);ok()
    ok=sign('hours',580,676,432,336,'#eee8cd')
    txt(216,63,'ОТКРЫТО',61,navy)
    txt(216,165,'24',118,orange)
    txt(216,263,'КРУГЛОСУТОЧНО',37,navy);ok()
    ok=sign('coffee',1530,0,512,637,'#412720')
    txt(256,81,'ГОРЯЧИЙ',72,gold);txt(256,201,'КОФЕ',123)
    dr.ellipse((289,354,444,493),outline=snow,width=19)
    dr.rounded_rectangle((120,345,371,537),55,snow)
    dr.ellipse((118,318,374,385),snow)
    dr.ellipse((138,335,355,374),ink)
    dr.ellipse((68,521,417,556),snow)
    txt(256,594,'С СОБОЙ',54,gold);ok()
    ok=sign('oil',1530,650,512,364,blue)
    txt(256,65,'АВТОМАСЛА',57)
    dr.rectangle((0,135,515,166),gold);dr.rectangle((0,168,515,182),orange)
    txt(256,263,'10W–40',96,snow,'Condensed-BoldOblique');ok()
    pix=np.asarray(img).astype('f')
    x,y,f=field(2048,1024,1171)
    tone=.964+f(2,54)*.013+f(17,131)*.019+f()*.017
    return jpeg(pix*tone[...,None],87),rects
