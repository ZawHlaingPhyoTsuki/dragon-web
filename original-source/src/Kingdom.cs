using System;
using System.Collections.Generic;

// All roofs loft from curved quadrants. Lantern hoods, forked end tiles, exposed
// beams, drying racks and split cloth strips are actual meshes in the same world.
sealed partial class Kingdom{
    struct Group{public Batch batch;public V p;public float radius;}
    List<Group> groups=new List<Group>();
    public List<Bound> solids=new List<Bound>();
    internal struct Gate{public V p;public Axes ax;public float size;}
    internal readonly List<Gate> gates=new List<Gate>();
    readonly Device d;Land land;Shapes m;
    V origin;float scale;Axes ax;
    Rand r=new Rand(77004);
    internal readonly Paths paths=new Paths();
    static V Vermilion=V.Hex(0xb32b13),Lacquer=V.Hex(0x6e210f),Timber=V.Hex(0x3e251d),
        Gold=V.Hex(0xc89039),Roof=V.Hex(0x253036),Jade=V.Hex(0x38605b),
        Lime=V.Hex(0xdcc59f),Stone=V.Hex(0x6e6d5d),Shutter=V.Hex(0x272424);
    public Kingdom(Device device,Land ground){
        d=device;land=ground;
        foreach(Site s in Site.All){
            if(s.x==436||s.x==-305||s.x==159||s.x==-968){Keep(s);continue;}
            Pagoda(s);
            if(s.size>2.34f)Court(s);
        }
        Ring(0,574,1.05f);
        Ring(0,738,.982f);
        Ring(0,895,1.16f);
        Ring(-68,288,.421f);
        Ring(-115,519,.46f);
        Ring(110,399,.55f);
        Ring(60,2410,1.75f);
        Ring(220,2655,2.21f);
        for(int sign=-1;sign<=1;sign+=2){
            Lantern(10.83f*sign,4.04f,1.03f);Lantern(12.46f*sign,-4,.84f);
            for(int i=0;i<22;i++){
                float z=533+17.87f*i;
                float x=Journey.Route(z)+sign*(11.1f+2.13f*M.Sin(i*2.31f));
                if(land.Sample(x,z)>1)Lantern(x,z,r.Range(.754f,1.42f));
            }
        }
        Village(-86,265,86,32,1);Village(95,517,51,14,.91f);
        Village(-172,693,98,19,1.2f);Village(-69,882,54,17,.81f);
        Village(335,2668,211,53,1.3f);Village(-329,2972,248,43,1.55f);
        Village(766,3118,245,47,1.67f);Village(-1156,2807,257,58,1.54f);
        Village(173,3847,326,51,1.7f);Village(-460,-689,236,51,1.4f);
        Bridge(new V(160,4,309),103,-.396f,1.09f);
        Bridge(new V(126,5,562),96,.58f,1.11f);
        Bridge(new V(81,12,2698),381,-.03f,2.1f);
        Bridge(new V(-519,13,2917),337,-.43f,1.87f);
        Bridge(new V(841,16,2941),418,.91f,2.429f);
        Orchards();WindRoad();paths.Bake(d);
        Console.WriteLine("Architectural groups "+groups.Count);
    }
    void Begin(V pos,float yaw,float size){
        origin=pos;ax=new Axes(yaw,0,0);scale=size;m=new Shapes();
    }
    void End(){
        V lo=new V(99999,99999,99999),hi=-lo;
        for(int i=0;i<m.v.Count;i++){
            Vertex v=m.v[i];v.p=origin+ax.Local(v.p)*scale;v.n=ax.Local(v.n);m.v[i]=v;
            lo.x=M.Min(lo.x,v.p.x);lo.y=M.Min(lo.y,v.p.y);lo.z=M.Min(lo.z,v.p.z);
            hi.x=M.Max(hi.x,v.p.x);hi.y=M.Max(hi.y,v.p.y);hi.z=M.Max(hi.z,v.p.z);
        }
        groups.Add(new Group{batch=m.Bake(d),p=(lo+hi)*.5f,radius=(hi-lo).Len*.5f});m=null;
    }
    void Block(float x,float y,float z,float w,float h,float l,V c,int mat=5){m.Brick(new V(x,y,z),new V(w,h,l),c,mat);}
    void Column(float x,float y,float z,float h,float radius,V col,int sides=10){
        V p=new V(x,y,z);m.Beam(p,p.Up(h),radius,col,5,sides);
    }
    void Eaves(float y,float a,float b,float peak,V tile,bool detail){
        int subdivisions=detail?14:6,rings=detail?6:4;
        for(int side=0;side<4;side++){
            int start=m.v.Count;
            V u=side==0?V.X:side==1?V.Z:side==2?-V.X:-V.Z;
            V forward=u.Cross(V.Y);
            float w=side%2==0?a:b,l=side%2==0?b:a;
            V prev=V.Zero,ridge=V.Zero;
            for(int j=0;j<=rings;j++){
                float q=(float)j/rings;
                float inset=q*(M.Min(w,l)-.44f);
                float radius=w-inset,reach=l-inset;
                float rise=peak*(.32f*q+.68f*q*q);
                for(int i=0;i<=subdivisions;i++){
                    float s=i*2f/subdivisions-1;
                    float edge=M.Pow(M.Abs(s),3.45f);
                    float flick=edge*peak*.42f*M.Sq(1-q);
                    V p=u*(s*radius)+forward*reach+V.Y*(y+rise+flick);
                    V n=(V.Y+forward*((.32f+q*1.36f)*peak/M.Min(a,b))-u*(s*s*s*(1-q)*.65f)).Unit;
                    m.v.Add(new Vertex(p,n,tile,6,s*radius,q*peak,.82f+.18f*q));
                }
            }
            m.Grid(start,subdivisions,rings);
            for(int i=0;i<=subdivisions;i++){
                V p=m.v[start+i].p;
                if(i>0){
                    m.Beam(prev,p,.162f,Roof,6,5);
                    if(detail)m.Beam(prev.Up(-.202f),p.Up(-.202f),.106f,Gold,7,5);
                }
                prev=p;
            }
            for(int j=0;j<=rings;j++){
                V p=m.v[start+j*(subdivisions+1)].p.Up(.12f);
                if(j>0)m.Beam(ridge,p,.201f,Jade,6,6);
                else{
                    V horn=p+forward*.79f-u*.65f;
                    m.Tube(p,horn.Up(.086f),horn.Up(.98f),.239f,.018f,Gold,7,6,6);
                    if(detail){
                        m.Beam(p,p.Up(-.86f),.037f,Gold,7,5);
                        m.Tube(p.Up(-.78f),p.Up(-1.14f),p.Up(-1.253f),.112f,.296f,Gold,7,4,8);
                    }
                }
                ridge=p;
            }
        }
        if(a>b+.05f)Block(0,y+peak+.011f,0,(a-b)*2+1.8f,.48f,.81f,tile,6);
        else Block(0,y+peak,0,1.41f,.63f,1.41f,Jade,6);
    }
    void Rails(V a,V b,int divisions,float height,bool detail=true){
        m.Beam(a.Up(height),b.Up(height),.119f,Vermilion,5,5);
        if(detail)m.Beam(a.Up(height*.49f),b.Up(height*.49f),.073f,Lacquer,5,5);
        for(int i=0;i<=divisions;i++){
            V p=V.Lerp(a,b,(float)i/divisions);
            m.Beam(p,p.Up(height+.203f),.109f,Vermilion,5,5);
            if(detail)m.Beam(p.Up(height+.203f),p.Up(height+.353f),.125f,Gold,7,5);
        }
    }
    void Pagoda(Site site){
        Begin(new V(site.x,site.h-.22f,site.z),site.yaw,site.size);
        bool ornate=site.size<2.35f||site.z<4000;
        float baseWidth=19.8f;
        Block(0,-2.42f,0,baseWidth+1,5.98f,baseWidth+1,Stone,2);
        for(int j=0;j<5;j++){
            float w=baseWidth-.434f*j;
            Block(0,.36f+j*.422f,0,w,.473f,w,j==4?Lime:Stone,2);
        }
        for(int j=0;j<10;j++)Block(0,.116f+j*.211f,-12.78f+.37f*j,6,.261f,1,Lime*.76f,2);
        for(int k=0;k<site.tiers;k++){
            float y=2.31f+k*6.665f,w=8.31f-.66f*k;
            float high=k==0?5.6f:4.82f;
            Block(0,y-.32f,0,w*2+2,.62f,w*2+2,Lacquer);
            Block(0,y+high*.45f,0,w*1.59f,high,w*1.59f,Lime,8);
            for(int side=0;side<4;side++){
                V u=side==0?V.X:side==1?V.Z:side==2?-V.X:-V.Z;
                V o=u.Cross(V.Y);
                V front=V.Y*y+o*w;
                m.Box(front+V.Y*(.476f*high)-o*(w*.18f),u*w*.67f,V.Y*(.339f*high),o*.129f,Shutter,9);
                int n=k<2?6:4;
                for(int j=0;j<n;j++){
                    V p=front+u*(w*(j*2f/n-1));
                    m.Beam(p,p.Up(high),.239f,Vermilion,5,8);
                    m.Beam(p,p.Up(.34f),.283f,Stone,2,8);
                    m.Box(p.Up(high-.739f),u*.643f,V.Y*.218f,o*.678f,Lacquer);
                    m.Box(p.Up(high-.386f),u*.874f,V.Y*.173f,o*1.032f,Vermilion);
                    if(ornate)m.Box(p.Up(high-.623f),u*.722f,V.Y*.049f,o*.73f,Gold,7);
                }
                m.Box(front.Up(high-.281f),u*(w+.83f),V.Y*.28f,o*.259f,Lacquer);
                m.Box(front.Up(.52f),u*(w+.15f),V.Y*.096f,o*.155f,Gold,7);
                if(k>0||side!=2)Rails(front-u*w+o*.48f,front+u*w+o*.48f,n,1,ornate);
            }
            Eaves(y+high,w+3.24f,w+3.24f,k==site.tiers-1?5.39f:3.11f,k%2==0?Roof:Jade*.68f,ornate);
        }
        float finial=2.31f+(site.tiers-1)*6.665f+10.22f;
        m.Tube(V.Y*finial,V.Y*(finial+4.3f),V.Y*(finial+9.58f),.472f,.026f,Gold,7,4,9);
        for(int j=0;j<8;j++)Column(0,finial+j*.703f,0,.288f,1.28f-.113f*j,Gold,10);
        End();
        solids.Add(new Bound(origin,site.size*11,site.size*(finial+9)));
    }
    void Court(Site s){
        float radius=s.rad*.828f;
        for(int k=0;k<8;k++){
            float a=s.yaw+k*M.Pi*.25f;
            float x=s.x+M.Cos(a)*radius,z=s.z+M.Sin(a)*radius;
            Cabin(x,z,-a,s.size*.443f,k%2==0);
        }
        Begin(new V(s.x,s.h,s.z),s.yaw,1);
        Block(0,-4.4f,0,radius*1.62f,9,radius*1.62f,Stone,2);
        End();
    }
    void Ring(float dx,float z,float size){
        float x=dx+Journey.Route(z);float orientation=M.Atan(Journey.Slope(z),1);
        float pad=M.Max(0,land.Sample(x,z));
        Begin(new V(x,pad,z),orientation,size);
        gates.Add(new Gate{p=origin,ax=ax,size=size});
        AtGate();
        float w=17.2f;
        for(int side=-1;side<=1;side+=2){
            V a=new V(w*side,-8,0),b=new V(.931f*w*side,23.87f,0);
            m.Tube(a,V.Lerp(a,b,.5f),b,1.215f,.775f,Vermilion,5,5,16);
            m.Beam(a,V.Lerp(a,b,.363f),1.288f,Stone,2,12);
            for(int j=0;j<3;j++)m.Beam(V.Lerp(a,b,.371f+j*.017f),V.Lerp(a,b,.38f+j*.017f),1.109f,j==1?Gold:Lacquer,7);
            Block(side*w*.94f,23.337f,0,3.91f,.93f,3.64f,Shutter);
            solids.Add(new Bound(origin+ax.r*side*w*size,1.26f*size,24*size));
            Flag(new V(w*side,18,-.56f),side*1.52f,r.Range(4.21f,7.64f));
        }
        Block(0,19.72f,0,41.3f,1.27f,1.066f,Vermilion);
        for(int i=-8;i<=8;i++)
            solids.Add(new Bound(origin+ax.Local(i*2.65f,19.11f,0)*size,1.52f*size,6.38f*size));
        Block(0,21.76f,0,2.81f,4.26f,1.816f,Gold,7);
        Block(0,21.813f,0,2.33f,3.73f,1.98f,Shutter,5);
        for(int s=-1;s<=1;s+=2)Crest(new V(0,21.71f,s*1.053f),1,s);
        for(int s=-1;s<=1;s+=2){
            V root=new V(s*16.32f,18.916f,-1.01f);
            m.Beam(root-V.X*1.7f,root+V.X*1.7f,.139f,Gold,7);
            m.Beam(root.Up(-.58f)-V.X*1.48f,root.Up(-.58f)+V.X*1.48f,.089f,Gold,7);
            Flag(root+V.X*(1.84f*s),1.032f,6.3f);
        }
        for(int j=0;j<22;j++){
            float u=j/22f,v=(j+1)/22f;
            float a=u*2-1,b=v*2-1;
            V p=new V(a*24,24+2.59f*M.Pow(a,4),0),q=new V(b*24,24+2.59f*M.Pow(b,4),0);
            V dir=(q-p)*.518f;
            m.Box((p+q)*.5f,dir,V.Y*.689f,V.Z*1.27f,Lacquer);
            m.Box((p+q)*.5f+V.Y*.913f,dir,V.Y*.319f,V.Z*1.59f,Roof,6);
            V l=new V(15.1f*a,16.57f+1.53f*a*a,0),h=new V(15.1f*b,16.57f+1.53f*b*b,0);
            m.Beam(l,h,.087f,Gold,5,5);
            if(j%2==1)Flag(l,.273f,.95f);
        }
        End();
    }
    void Flag(V top,float width,float len){
        int start=m.v.Count;
        for(int j=0;j<=12;j++)for(int i=0;i<=4;i++){
            float f=i/4f,k=j/12f;
            V p=top+new V(width*(f-.5f),-len*k*(.95f+.06f*M.Sin(22*f)),0);
            V c=len<2?Lime:i==0||i==4?Gold:Vermilion;
            m.v.Add(new Vertex(p,-V.Z,c,10,f,k));
        }
        m.Grid(start,4,12);
    }
    void Lantern(float x,float z,float size){
        Begin(land.Point(x,z),0,size);
        Block(0,.128f,0,1.24f,.484f,1.24f,Stone,2);
        Column(0,.15f,0,1.39f,.242f,Stone,8);
        Block(0,1.39f,0,1.116f,.29f,1.116f,Stone,2);
        Block(0,1.861f,0,.764f,.71f,.764f,V.Hex(0xf9ae57),11);
        lights.Add(new Instance(origin.Up(1.861f*scale),.43f*scale,new V(1,.361f,.061f),0,.39f,z,x,0));
        for(int s=-1;s<=1;s+=2)for(int q=-1;q<=1;q+=2)Column(s*.368f,1.43f,q*.368f,.862f,.073f,Timber,5);
        Block(0,2.29f,0,1.42f,.18f,1.42f,Roof,2);
        m.Tube(V.Y*2.38f,V.Y*2.536f,V.Y*2.862f,.778f,.052f,Roof,2,5,8);
        m.Tube(V.Y*2.774f,V.Y*2.941f,V.Y*3.193f,.157f,.018f,Gold,7,6,9);
        Column(0,1.117f,0,.214f,.397f,Stone,8);
        Column(0,.392f,0,.138f,.371f,Stone,8);
        Column(0,2.745f,0,.095f,.217f,Stone,8);
        for(int side=0;side<4;side++){
            V u=side==0?V.X:side==1?V.Z:side==2?-V.X:-V.Z;
            V facing=u.Cross(V.Y);
            V n=facing*.392f+V.Y*1.859f;
            m.Box(n,u*.202f+V.Y*.22f,u*.017f-V.Y*.018f,facing*.024f,Timber);
            m.Box(n,u*.202f-V.Y*.22f,u*.017f+V.Y*.018f,facing*.024f,Timber);
            for(int s=-1;s<=1;s+=2)m.Beam(n+u*.226f*s-V.Y*.356f,n+u*.226f*s+V.Y*.34f,.022f,Timber,5,5);
            V p=facing*.714f+u*.709f+V.Y*2.32f;
            m.Tube(p,p+facing*.084f+u*.084f,p.Up(.198f)+facing*.113f+u*.113f,.109f,.013f,Jade,6,6,6);
            m.Beam(p,V.Y*2.856f,.061f,Roof,6,6);
            m.Beam(p.Up(-.07f),p.Up(-.071f)-u*1.423f,.032f,Gold,7,6);
        }
        End();
    }
    void Cabin(float x,float z,float yaw,float size,bool broken){
        Begin(land.Point(x,z),yaw,size);
        paths.House(origin,size);
        Block(0,-3.32f,0,10,7.531f,7.11f,Stone,2);
        Block(0,.478f,0,11.13f,.48f,8.5f,Timber);
        Block(0,2.311f,0,9.43f,3.814f,5.82f,broken?Stone:Lime,8);
        for(int side=-1;side<=1;side+=2){
            for(int j=0;j<=4;j++){
                if(broken&&j==2)continue;
                Block(2.42f*(j-2),2.29f,3.291f*side,.315f,4.27f,.346f,Timber);
            }
            Block(.4f,2.076f,3*side,3.37f,3.22f,.174f,Shutter,9);
        }
        Eaves(4.24f,6.4f,4.39f,r.Range(2.19f,3.37f),broken?V.Hex(0x4f4939):Roof,false);
        if(!broken)Block(3.64f,5.3f,0,1,3.67f,1,Stone,2);
        Timberwork(broken);
        End();
        solids.Add(new Bound(origin,5.79f*size,7.58f*size));
    }
    void Village(float x,float z,float rad,int count,float size){
        for(int j=0;j<count*4&&count>0;j++){
            V pick=r.Disc(rad)+new V(x,0,z);
            V p=land.Point(pick.x,pick.z);
            if(p.y<1.7f||land.Normal(p.x,p.z,7).y<.867f||Site.Reserved(p.x,p.z,8))continue;
            if(p.z<1580&&M.Abs(p.x-Journey.Route(p.z))<27)continue;
            bool ok=true;
            foreach(Bound b in solids)if((b.c-p).Flat.Len<b.r+size*8){ok=false;break;}
            if(!ok)continue;
            Cabin(p.x,p.z,.233f+r.Range(-.212f,.19f)+r.Int(3)*M.Pi*.5f,size*r.Range(.66f,1.37f),j%3==0);
            count--;
        }
    }
    void Bridge(V p,float span,float yaw,float size){
        Begin(p,yaw,size);float length=span/size;
        int segments=(int)(length/6);
        V last=V.Zero;
        for(int j=0;j<=segments;j++){
            float x=(float)j/segments;
            V v=new V((x-.5f)*length,5*M.Sin(x*M.Pi),0);
            if(j>0){
                m.Box((last+v)*.5f,(v-last)*.511f,V.Y*.31f,V.Z*2.813f,Lacquer);
                Rails(last+V.Z*2.41f,v+V.Z*2.41f,2,1.4f,false);
                Rails(last-V.Z*2.41f,v-V.Z*2.41f,2,1.4f,false);
            }
            solids.Add(new Bound(origin+ax.Local(v-V.Y*.59f)*size,3.12f*size,2.04f*size));
            if(j%2==1)Block(v.x,v.y-9.37f,0,2.31f,18.47f,5.18f,Stone,2);
            last=v;
        }
        End();
    }
    public void Draw(Camera cam,int pass,V focus,float extent){
        float k=cam.Tan;
        foreach(Group g in groups){
            V v=g.p-(pass==0?cam.p:focus);float r=g.radius;
            if(pass==0){
                float z=v.Dot(cam.axis.f);
                if(z<-r||z>6580+r||M.Abs(v.Dot(cam.axis.u))>z*k+1.42f*r||M.Abs(v.Dot(cam.axis.r))>z*k*1.78f+r*1.74f)continue;
            }else if(v.Len>extent*1.71f+r+86)continue;
            g.batch.Draw(d);
        }
    }
}