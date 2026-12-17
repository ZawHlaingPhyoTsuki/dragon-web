using System;
using System.Collections.Generic;
using P=System.IntPtr;

// Near maples are irregular woody skeletons with dozens of separate leaf pads.
// Distant crowns become crossed, wind-animated silhouettes.
unsafe class Grove{
    const int types=4;
    Batch[] maples=new Batch[types],cast=new Batch[types];
    struct Block{public V center;public int start,count;public float rad;}
    List<Block> stand=new List<Block>();
    public List<Instance> trees=new List<Instance>();
    P near,far;
    P bough,twig,tint,cutout;
    Device.Tex sprays,maple,fir;
    const int MaxCount=900,Stride=types*MaxCount,Start=4*Stride;
    Instance[] local=new Instance[Start+16000];
    readonly float[] depthKeys=new float[Start];
    int[] nlocal=new int[4*types];
    Rand rng;
    static V bark=V.Hex(0x48312c);
    static void Pad(Shapes m,Rand r,V p,float scale,V col,V away){
        for(int i=0;i<5;i++){
            float a=r.Range(0,M.Tau),k=r.Range(-.72f,1.1f);
            V u=new V(M.Cos(a),r.Range(-.235f,.235f),M.Sin(a)).Unit;
            V w=new V(-M.Sin(a)*M.Cos(k),M.Sin(k),M.Cos(a)*M.Cos(k));
            if(i==2)w=V.Y;
            u*=scale*r.Range(.882f,1.41f);w*=scale*r.Range(.58f,1.14f);
            V q=p+r.Disc(.53f*scale).Up(r.Range(-.52f,.51f)*scale);
            int j=m.v.Count;
            for(int l=0;l<4;l++){
                V dir=u*(l==0||l==3?-1:1)+w*(l<2?-1:1);
                V normal=(away*.7f+V.Y*.72f+dir.Unit*.95f).Unit;
                m.v.Add(new Vertex(q+dir,normal,col,1,l==0||l==3?0:1,l<2?0:1,.76f+.22f*normal.y,r.F()));
            }
            m.Quad(j,j+1,j+2,j+3);
        }
    }
    static Batch Maple(Device d,int seed,out Batch casts){
        Rand r=new Rand(seed);Shapes m=new Shapes(),shadow=new Shapes();
        float height=r.Range(12.1f,16.5f);
        V basePt=V.Y*(-1.81f),bend=r.Disc(1.83f).Up(6.21f),peak=r.Disc(2.61f).Up(height);
        m.Tube(basePt,bend,peak,.888f,.127f,bark,0,12,12,.119f);
        shadow.Tube(basePt,bend,peak,.888f,.127f,bark,0,6,8,.081f);
        for(int i=0;i<9;i++){
            V off=r.Ring(r.Range(1.6f,3.87f));
            m.Tube(Shapes.Mix(basePt,bend,peak,r.Range(.176f,.32f)),off*.26f,off.Up(-.87f),.42f,.071f,bark,0,5,6,.17f);
        }
        for(int j=0;j<11;j++){
            float ratio=j/11f;
            V origin=Shapes.Mix(basePt,bend,peak,r.Range(.34f,.493f)+ratio*.41f);
            float a=j*2.394f+seed;
            V dir=new V(M.Cos(a),0,M.Sin(a));
            V tip=origin+dir*(r.Range(6.56f,9.13f)*(1-.52f*ratio))+V.Y*r.Range(2.5f,5.232f);
            V elbow=V.Lerp(origin,tip,.523f)+r.Disc(2.177f).Up(r.Range(-1.4f,1.75f));
            V c=bark*r.Range(.67f,1.12f);
            m.Tube(origin,elbow,tip,.336f-.137f*ratio,.048f,c,0,6,7,.128f);
            shadow.Tube(origin,elbow,tip,.336f-.137f*ratio,.048f,c,0,3,4,.128f);
            for(int k=0;k<5;k++){
                V q=Shapes.Mix(origin,elbow,tip,.29f+k*.157f);
                V target=q+r.Ring(r.Range(1.78f,3.838f)).Up(r.Range(.41f,3.177f));
                V branch=V.Lerp(q,target,.5f).Up(r.Range(-1.23f,1.21f));
                m.Tube(q,branch,target,.131f,.015f,bark,0,4,5,.091f);
                for(int l=0;l<3;l++){
                    V p=Shapes.Mix(q,branch,target,r.Range(.644f,.98f));
                    V leaf=p+r.Disc(1.72f).Up(r.Range(.28f,1.38f));
                    m.Tube(p,V.Lerp(p,leaf,.37f).Up(.283f),leaf,.053f,.011f,bark,0,2,4);
                    float brightness=r.Range(.83f,1.13f)*(.72f+leaf.y*.017f);
                    V color=new V(brightness,brightness*r.Range(.73f,1.49f),brightness*.92f);
                    int start=m.v.Count;
                    Pad(m,r,leaf,r.Range(1.18f,2.04f),color,(leaf-peak*.67f).Unit);
                    // Preserve the full leaf silhouettes and larger branches
                    // for the real-time shadow and water reflection passes.
                    for(int pad=start;pad<m.v.Count;pad+=4){
                        int id=shadow.v.Count;
                        for(int h=0;h<4;h++)shadow.v.Add(m.v[pad+h]);
                        shadow.Quad(id,id+1,id+2,id+3);
                    }
                }
            }
        }
        casts=shadow.Bake(d);return m.Bake(d);
    }
    Land ground;
    public Grove(Device d,Land land){
        ground=land;
        bough=d.Compile("Grove","Tree",true,7);twig=d.Compile("Grove","Stand",true);
        tint=d.Compile("Grove","Autumn",false);cutout=d.Compile("Grove","Silhouette",false);
        sprays=Ink.Leaves(d);maple=Ink.Tree(d,false);fir=Ink.Tree(d,true);
        for(int i=0;i<types;i++)maples[i]=Maple(d,1724+i*123,out cast[i]);
        rng=new Rand(3848);
        var distant=new List<Instance>(262144);
        Rand seedlings=new Rand(19490);
        // Forest's edge and the scarlet passage come first, giving them stable identities.
        for(int j=-11;j<=22;j++)for(int i=-14;i<=14;i++){
            float x=i*63,z=j*63;
            for(int k=0;k<59;k++){
                float u=x+rng.Range(-31.5f,31.5f),w=z+rng.Range(-31.5f,31.5f);
                float track=Journey.Route(w),dx=M.Abs(u-track);
                float wood=M.Window(482,641,921,1010,w);
                if(dx<14.2f+8.5f*(1-wood))continue;
                float f=M.Fb(u*.0064f,w*.0076f+13);
                float meadow=M.S(274,134,dx)*M.Window(9,84,519,617,w);
                float amount=M.Lerp(M.S(.45f,.676f,f)*.64f,.806f,wood*M.S(287,129,dx));
                if(w<56&&M.Abs(u)<88)amount=0;
                if(rng.F()>amount*(1-.982f*meadow))continue;
                V p=ground.Point(u,w);
                if(p.y<1.36f||p.y>325||ground.Normal(u,w).y<.642f)continue;
                float size=rng.Range(.44f,1.254f);
                if(wood>.16f&&dx<62)size*=rng.Range(.746f,1.475f);
                TreeAt(u,w,size,Color(wood));
            }
        }
        // A few maples stand against the sky along the lip and on the two riverbanks.
        TreeAt(-28,3,1.01f,V.Hex(0xe13616));TreeAt(19,-2.1f,1.18f,V.Hex(0xb72118));
        TreeAt(-25,5,1.02f,Color(1));TreeAt(25,4,.94f,Color(1));
        TreeAt(-27,336,.98f,Color(1),true);
        for(int i=0;i<70;i++){
            float z=rng.Range(193,580);
            float x=Journey.Route(z)+(i%2==0?1:-1)*rng.Range(35,156);
            if(ground.Sample(x,z)>1.56f)TreeAt(x,z,rng.Range(.57f,1.24f),Color(.88f));
        }
        for(int j=-22;j<=30;j++)for(int i=-22;i<=22;i++){
            int first=distant.Count;float hi=-100,lo=2500;
            float cx=i*235,cz=j*235;
            float dist=M.Max(M.Abs(cx),M.Abs(cz-960));
            if(dist>6190)continue;
            int n=(int)M.Lerp(661,107,M.S(480,3960,dist));
            for(int k=0;k<n;k++){
                float x=cx+rng.Range(-117.5f,117.5f),z=cz+rng.Range(-117.5f,117.5f);
                float dx=M.Abs(x-Journey.Route(z));
                if(M.Abs(x)<300&&z>-82&&z<951&&dx<209)continue;
                if(dx<25&&z<1850)continue;
                float h=ground.Sample(x,z);
                if(h<1.17f||h>936||Site.Reserved(x,z,6))continue;
                float slope=ground.Normal(x,z,4).y;
                if(slope<.293f||rng.F()>M.S(.274f,.69f,slope))continue;
                float cluster=M.Fb(x*.00482f,z*.00411f);
                if(rng.F()>M.S(.276f,.557f,cluster)*M.S(914,514,h))continue;
                float alt=M.S(164,510,h);
                bool pine=rng.F()<.227f+.66f*alt+.41f*M.N(x*.0032f,z*.0032f);
                float size=rng.Range(.46f,1.29f)*(1-.29f*alt)*(1+.326f*M.S(765,3018,dist));
                V col=pine?rng.Color(0x162c26,0x526735):Color(M.S(.47f,.73f,M.N(x*.00143f+10,z*.0021f)));
                distant.Add(new Instance(new V(x,h-2.1f*size,z),size,col,rng.Range(0,M.Tau),pine?2:1,rng.F(),0,rng.F()));
                hi=M.Max(hi,h);lo=M.Min(lo,h);
                // Small companion trees grow close to a parent in moisture
                // pockets, giving each band of woodland an uneven perimeter.
                float spread=M.S(.31f,.64f,cluster)*M.S(5100,2500,dist);
                int neighbours=(int)(seedlings.F()+spread*1.65f);
                for(int child=0;child<neighbours;child++){
                    V offset=seedlings.Ring(seedlings.Range(6,20));
                    float u=x+offset.x,w=z+offset.z;
                    float y=ground.Sample(u,w);
                    if(y<1.39f||M.Abs(y-h)>15||Site.Reserved(u,w,4))continue;
                    if(M.Abs(u-Journey.Route(w))<(w<900?42:29)&&w<1850)continue;
                    float size2=size*seedlings.Range(.51f,.931f);
                    V shade=col*seedlings.Range(.741f,1.184f);
                    distant.Add(new Instance(new V(u,y-1.51f*size2,w),size2,shade,seedlings.F()*M.Tau,pine?2:1,seedlings.F(),0,seedlings.F()));
                }
            }
            if(distant.Count>first)stand.Add(new Block{center=new V(cx,(hi+lo)*.5f+12,cz),start=first,count=distant.Count-first,rad=192+(hi-lo)*.5f});
        }
        // Detailed tree instances can use the same far representation outside the grove.
        near=d.Buffer(local.Length*48,1,P.Zero,true);
        fixed(Instance* p=distant.ToArray())far=d.Buffer(distant.Count*48,1,(P)p);
        Console.WriteLine("Near trees "+trees.Count+", wooded ranges "+distant.Count);
    }
    V Color(float red){
        V leaf=rng.Color(0x294436,0x758448);
        V maple=rng.F()<.76f?rng.Color(0x941d28,0xe5461b):rng.Color(0xac2a17,0xe99635);
        return V.Lerp(leaf,maple,M.S(.34f,.86f,red*.68f+rng.F()*.51f));
    }
    public void TreeAt(float x,float z,float scale,V col,bool optional=false){
        if(Site.Reserved(x,z)||(optional&&Math.Abs(x-Journey.Route(z))<26))return;
        if(z>811&&z<897){
            float gap=x-Journey.Route(z);
            if(gap>0&&gap<29)x+=M.S(897,865,z)*M.S(811,842,z)*M.Max(0,27-gap);
        }
        V p=ground.Point(x,z);
        trees.Add(new Instance(p,scale,col,rng.Range(0,M.Tau),1,rng.F(),rng.Int(types),rng.F()));
    }
    void Include(int group,Instance plant){
        int k=group*types+(int)plant.c;
        if(nlocal[k]<MaxCount)local[k*MaxCount+nlocal[k]++]=plant;
    }
    public void Prepare(Device d,Camera camera,V lightX,V lightY,V[] centers,float[] widths){
        Array.Clear(nlocal,0,nlocal.Length);
        int start=Start,n=start;
        float tan=camera.Tan;
        foreach(Instance plant in trees){
            V v=plant.p-camera.p;
            float dist2=v.Len2;
            float z=v.Dot(camera.axis.f);
            if(dist2>530*530&&(z<-40||M.Abs(v.Dot(camera.axis.r))>z*tan*1.778f+42||M.Abs(v.Dot(camera.axis.u))>z*tan+42))continue;
            if(dist2<215*215){
                float size=plant.size;
                V p=plant.p.Up(10*size);
                float radius=17.2f*size+.47f;
                if(camera.Sees(p,radius))Include(0,plant);
                V reflected=new V(p.x,-p.y,p.z);
                if(camera.Sees(reflected,radius))Include(3,plant);
                for(int j=1;j<=2;j++){
                    V offset=p-centers[j];
                    if(M.Abs(offset.Dot(lightX))<widths[j]+radius&&M.Abs(offset.Dot(lightY))<widths[j]+radius)
                        Include(j,plant);
                }
            }
            if(dist2>152*152&&n<local.Length){Instance copy=plant;copy.c=-1;local[n++]=copy;}
        }
        // Depth scheduling only. Opaque cut-out leaves and branches in
        // front can reject work on more distant surfaces. Use light space
        // for the two cascades and the reflected camera for the river.
        if(d.Live){
            V lightDepth=lightX.Cross(lightY),eyeDepth=camera.axis.f;
            for(int group=0;group<4;group++){
                V axis=group==0?eyeDepth:group==3?new V(eyeDepth.x,-eyeDepth.y,eyeDepth.z):lightDepth;
                for(int type=0;type<types;type++){
                    int k=group*types+type,first=k*MaxCount,end=first+nlocal[k];
                    if(nlocal[k]<2)continue;
                    for(int i=first;i<end;i++)depthKeys[i]=axis.Dot(local[i].p)+axis.y*local[i].size*10;
                    Array.Sort(depthKeys,local,first,nlocal[k]);
                }
            }
        }
        visible=n-start;
        fixed(Instance* p=local)d.Upload(near,(P)p,n*48);
    }
    int visible;
    public void Draw(Device d,Camera cam,int pass,V center,float extent,bool high){
        d.Textures(5,sprays,maple,fir);
        if(d.Live&&pass!=3)DrawCrowns(d,cam,pass);
        d.Programs(twig,pass==0?tint:cutout,3);
        float tan=cam.Tan;
        if(pass!=1){
            foreach(Block b in stand){
                V diff=b.center-(pass==0?cam.p:center);
                float r=b.rad;
                if(pass==0){
                    float z=diff.Dot(cam.axis.f);
                    if(z<-r||z>(high?5900:4940)+r||M.Abs(diff.Dot(cam.axis.r))>z*tan*1.778f+1.79f*r||M.Abs(diff.Dot(cam.axis.u))>z*tan+1.39f*r)continue;
                }else if(diff.Len>extent*1.65f+r)continue;
                int verts=12;
                if(pass==0&&cam.p.y>=0){
                    float range=diff.Len-b.rad;
                    if(range<(high?631:379))verts=42;
                    else if(range<(high?1836:1100))verts=18;
                }
                d.Sprites(far,b.count,verts,48,b.start);
            }
            d.Sprites(near,visible,18,48,Start);
        }
        if(!d.Live&&pass!=3)DrawCrowns(d,cam,pass);
    }
    void DrawCrowns(Device d,Camera cam,int pass){
        d.Programs(bough,pass==0?tint:cutout,2);
        for(int i=0;i<types;i++){
            int k=i+types*(pass==0&&cam.p.y<0?3:pass);
            if(nlocal[k]==0)continue;
            Batch m=(d.Live&&(pass>0||cam.p.y<0))?cast[i]:maples[i];d.Instances(m.vb,m.ib,m.count,near,nlocal[k],48,0,k*MaxCount);
        }
    }
}