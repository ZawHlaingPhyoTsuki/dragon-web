using System;
using System.Collections.Generic;
using P=System.IntPtr;

// Faulted basalt and lichen form the walls and two free-standing spans of the gorge.
unsafe class Stone{
    readonly Land land;
    readonly Device d;
    Shapes m,growth;Rand rng=new Rand(91423);
    struct Block{public V p;public float radius;public Batch batch,foliage;}
    List<Block> rocks=new List<Block>();
    public List<Bound> solids=new List<Bound>();
    public struct Fall{
        public V p,normal,axis;public float height,width;
        public Fall(V pos,V dir,float h,float w){p=pos;normal=dir.Unit;axis=dir.Cross(V.Y).Unit;height=h;width=w;}
    }
    public List<Fall> falls=new List<Fall>();
    public struct Arch{public V p;public Axes ax;public float radius,high,thick;}
    public List<Arch> arches=new List<Arch>();
    static V shale=V.Hex(0x545753);
    void Start(){m=new Shapes();growth=new Shapes();}
    void Commit(){
        if(m.v.Count==0)return;
        V lo=new V(50000,50000,50000),hi=-lo;
        for(int i=0;i<m.v.Count;i++){
            V p=m.v[i].p;
            lo.x=M.Min(lo.x,p.x);lo.y=M.Min(lo.y,p.y);lo.z=M.Min(lo.z,p.z);
            hi.x=M.Max(hi.x,p.x);hi.y=M.Max(hi.y,p.y);hi.z=M.Max(hi.z,p.z);
        }
        rocks.Add(new Block{p=(lo+hi)*.5f,radius=(hi-lo).Len*.5f,batch=m.Bake(d),foliage=growth.Bake(d)});m=growth=null;
    }
    void Normals(int first,int count,int rows,bool reverse){
        for(int j=0;j<=rows;j++)for(int i=0;i<=count;i++){
            int n=first+j*(count+1)+i;
            V du=m.v[n+(i<count?1:1-count)].p-m.v[n+(i>0?-1:count-1)].p;
            V dv=m.v[n+(j<rows?1+count:0)].p-m.v[n-(j>0?1+count:0)].p;
            Vertex v=m.v[n];V norm=dv.Cross(du).Unit;
            if(reverse)norm=-norm;
            if(norm.Dot(v.n)<0)norm=-norm;
            v.n=(norm*.79f+v.n*.21f).Unit;
            m.v[n]=v;
        }
        m.Grid(first,count,rows);
    }
    static float Power(float x,float e){return (x<0?-1:1)*M.Pow(M.Abs(x),e);}
    void Boulder(V c,V size,float rot,int sides,int rows,bool tall=false,int mat=3){
        int first=m.v.Count;V col=rng.Color(0x44505a,0x89816d);
        float skew=rng.Range(-.277f,.27f),exponent=rng.Range(.419f,.789f),grain=rng.Range(14,213);
        Axes frame=new Axes(rot,rng.Range(-.22f,.168f),rng.Range(-.194f,.232f));
        if(tall)frame=new Axes(rot,rng.Range(-.045f,.041f),rng.Range(-.068f,.054f));
        for(int j=0;j<=rows;j++){
            float t=j/(float)rows;
            float h=Power(M.Sin((t-.5f)*M.Pi),tall?.842f:.62f);
            float w=Power(M.Max(.001f,M.Cos((t-.5f)*M.Pi)),tall?.24f:exponent);
            float shift=skew*(h+.12f*M.Sin(h*9));
            for(int k=0;k<=sides;k++){
                float a=M.Tau*k/sides,dX=M.Cos(a),dZ=M.Sin(a);
                float vein=M.N(2.36f*dX+grain+h*.411f,3.123f*dZ+h*.732f);
                float chip=M.N(5.3f*dX+grain+h*3,5.36f*dZ+h*4.55f);
                float fault=(.776f+.354f*vein+.151f*(chip-.5f))*(1-.102f*h);
                float x=Power(dX,exponent)*w*fault+shift,z=Power(dZ,exponent)*w*fault;
                V n=frame.Local(dX*w,h,dZ*w).Unit;
                V p=c+frame.Local(new V(x,h+.18f*w*(chip-.46f),z)*size);
                if(p.z>881&&p.z<1650){
                    float track=Journey.Route(p.z),hd=RouteCeiling(p.z);
                    if(p.y<hd+10){
                        float s=c.x<Journey.Route(c.z)?-1:1;
                        float clear=19.5f+M.Sin(p.z*.061f)*1.63f+M.N(p.y*.176f,p.z*.126f)*2.86f;
                        if((p.x-track)*s<clear){
                            float weight=M.S(hd+10,hd,p.y);
                            p.x=M.Lerp(p.x,track+s*clear,weight);
                        }
                    }
                }
                m.v.Add(new Vertex(p,n,col,mat,a,t,.756f+.229f*t,.52f+.46f*vein));
            }
        }
        Normals(first,sides,rows,false);
        if(size.y>2.7f&&size.x>1.82f){
            float rad=M.Min(size.x,size.z)*.83f;
            if(c.z>870&&c.z<1695)rad=M.Min(rad,M.Abs(c.x-Journey.Route(c.z))-18);
            if(rad>1.28f)solids.Add(new Bound(c.Up(-size.y*.89f),rad,1.78f*size.y));
        }
        if(c.z>933&&c.z<1585&&M.Abs(c.x-Journey.Route(c.z))<95&&size.y>2.48f&&c.y+size.y>3.81f&&c.y<100)
            Rootlets(c,size,first,sides,rows);
    }
    readonly Rand fern=new Rand(7489);
    void Frond(V p,V tip,V side,V norm,V col){
        int j=growth.v.Count;
        V mid=V.Lerp(p,tip,.433f);
        growth.v.Add(new Vertex(p,norm,col,12,.5f,0,.73f));
        growth.v.Add(new Vertex(mid+side,norm,col,12,0,.47f,.84f));
        growth.v.Add(new Vertex(tip,norm,col,12,.5f,1));
        growth.v.Add(new Vertex(mid-side,norm,col,12,1,.47f,.84f));
        growth.Quad(j,j+1,j+2,j+3);
    }
    void Rootlets(V c,V size,int first,int sides,int rows){
        int count=size.y>9?4:2;
        for(int i=0;i<count;i++){
            int corner=fern.Int(sides);
            int id=first+(rows-1-fern.Int(2))*(sides+1)+corner;
            V ledge=m.v[id].p;
            if(ledge.y<1.91f)continue;
            V outwards=(ledge-c).Flat.Unit;
            V across=V.Y.Cross(outwards);
            V tint=fern.Color(0x415727,0x9a9c3a);
            float height=fern.Range(.58f,1.46f);
            if(fern.F()<.21f)tint=fern.Color(0x984928,0xe58333);
            for(int k=0;k<22;k++){
                V root=ledge+fern.Disc(.43f);
                V off=fern.Ring(fern.Range(.17f,.94f))+outwards*.36f;
                V head=root+off.Up(fern.Range(.24f,1.24f))*height;
                V side=V.Y.Cross(off).Unit*(fern.Range(.072f,.181f)*height);
                Frond(root.Up(-.122f),head,side,(outwards+V.Y*fern.Range(.13f,1.27f)).Unit,tint*fern.Range(.58f,1.26f));
            }
            if(fern.F()>.63f)continue;
            for(int strand=0;strand<4;strand++){
                float length=fern.Range(.76f,1.2f)*M.Min(ledge.y-.68f,size.y*fern.Range(.64f,1.41f));
                V start=ledge+across*fern.Range(-.73f,.73f);
                V last=start;
                int links=(int)M.Limit(length*2.63f,7,19);
                for(int k=1;k<=links;k++){
                    float f=(float)k/links;
                    float push=M.Min(size.x,.96f+size.x*.41f)*M.S(0,.48f,f);
                    V pt=start+outwards*(push+.12f*M.Sin(f*7))+V.Y*(-length*f)+across*(.46f*M.Sin(f*3.58f*height+strand));
                    V w=across*.029f;
                    growth.Face(last+w,pt+w,pt-w,last-w,tint*.54f,12);
                    for(int s=-1;s<=1;s+=2){
                        V stretch=(across*s+outwards*.52f).Unit;
                        V end=pt+stretch*fern.Range(.143f,.363f)-V.Y*fern.Range(.155f,.534f);
                        Frond(pt,end,(stretch+V.Y*.73f).Unit*(.14f-.046f*f),(outwards+V.Y*.73f).Unit,tint*fern.Range(.63f,1.19f));
                    }
                    last=pt;
                }
            }
        }
    }
    public static float RouteCeiling(float z){
        return 22.5f+M.Window(1045,1121,1175,1249,z)*5.5f+M.S(1283,1376,z)*6+M.S(1368,1644,z)*209;
    }
    void Span(V center,float yaw,float radius,float high,float thick){
        Arch arch=new Arch{p=center,ax=new Axes(yaw,0,0),radius=radius,high=high,thick=thick};arches.Add(arch);
        Start();
        Axes ax=arch.ax;
        int first=m.v.Count;const int n=56,rows=128;
        for(int i=0;i<=rows;i++){
            float t=(float)i/rows,a=M.Lerp(-1.78f,1.83f,t);
            V pos=center+ax.Local(radius*M.Sin(a),high*M.Cos(a),2.86f*M.Sin(a*4.1f));
            float r=thick*(.894f+.17f*M.Sin(7*a)+.086f*M.Sin(a*16)+.38f*M.S(.46f,1.59f,M.Abs(a)));
            V outward=ax.Local(M.Sin(a),M.Cos(a),0);
            for(int j=0;j<=n;j++){
                float w=M.Tau*j/n;
                V dir=outward*M.Cos(w)+ax.f*M.Sin(w);
                float u=M.Cos(w),v=M.Sin(w);
                float scale=.755f+.46f*M.Fb(a*3.8f+u*1.175f,2.43f*v+a*.29f)+.127f*(M.N(a*15.78f+u*3,v*13.42f)-.5f);
                V delta=outward*Power(u,.68f)*r+ax.f*Power(v,.617f)*thick*1.31f;
                V p=pos+delta*scale;
                m.v.Add(new Vertex(p,dir,shale,3,t,w,.678f+.284f*dir.y,.76f));
            }
            if(i>6&&i<rows-6&&i%4==0){
                V crown=pos+outward*r*.88f;
                if(i%8==0)Sprout(crown,rng.Range(.24f,.67f));
            }
        }
        Normals(first,n,rows,true);
        for(int j=0;j<81;j++){
            float a=rng.Range(-1.431f,1.44f);
            V u=ax.Local(M.Sin(a),M.Cos(a),0);
            V pos=center+ax.Local(radius*M.Sin(a),high*M.Cos(a),2.86f*M.Sin(a*4.1f));
            V p=pos+u*thick*rng.Range(-.28f,.77f)+ax.f*thick*rng.Range(-1.093f,.97f);
            float r=rng.Range(.87f,4.73f);
            Boulder(p,new V(r,r*rng.Range(.63f,1.87f),r*1.08f),rng.Range(-.52f,.73f),9,7);
        }
        for(int side=-1;side<=1;side+=2){
            V foot=center+ax.r*(side*(radius+thick*.54f));
            Boulder(foot.Up(8),new V(thick*1.79f,high*.79f,thick*2.6f),yaw,27,21,true);
            Sprout(foot.Up(8+high*.79f),.72f);
        }
        Commit();
    }
    Grove grove;
    void Sprout(V p,float size){
        grove.trees.Add(new Instance(p.Up(-1.323f*size),size,rng.Color(0x24472a,0x8b8c41),rng.F()*M.Tau,1,rng.F(),rng.Int(4),rng.F()));
    }
    void Cataract(float z,int side,float height,float width,float offset){
        V foot=new V(Journey.Route(z)+side*(offset+3),0,z);
        float slope=Journey.Slope(z);
        V dir=new V(-side,0,side*slope-.158f).Unit;
        Fall f=new Fall(foot,dir,height,width);falls.Add(f);
        Start();
        V lip=foot-dir*15+V.Y*height;
        // Behind the curtain there is a continuous shelf and multiple vertical joints.
        for(int j=0;j<13;j++){
            float u=(j/12f-.5f);
            V p=lip+f.axis*width*u*1.304f-dir*rng.Range(9.68f,14.04f);
            float h=rng.Range(.98f,1.047f)*height;
            Boulder(p.Up(-height*.56f),new V(.225f*width,h*.568f,11.23f),M.Atan(dir.x,dir.z),15,19,true);
        }
        for(int s=-1;s<=1;s+=2){
            V p=lip+f.axis*(s*(width*.62f+8))-dir*1.29f;
            float h=height*rng.Range(.93f,1.38f);
            Boulder(p.Up(-height+h*.442f),new V(11.93f,h*.653f,14.28f),M.Atan(dir.x,dir.z),23,23,true);
            for(int j=0;j<18;j++){
                V q=p+rng.Disc(14).Up(-height+rng.Range(0,h*.892f));
                Boulder(q,new V(rng.Range(3,9),rng.Range(5,15),rng.Range(3,9)),.24f,11,9,true);
            }
            Sprout(p.Up(-height+h*1.084f),.683f);
        }
        for(int j=0;j<31;j++){
            V p=foot+f.axis*rng.Range(-.74f*width,.74f*width)+rng.Disc(6);
            float r=rng.Range(.57f,3.3f);
            Boulder(p.Up(-.39f),new V(r,r*rng.Range(.34f,1.39f),r*1.32f),rng.F()*3,8,5);
        }
        Commit();
    }
    public Stone(Device dev,Land ground,Grove plants){
        land=ground;d=dev;grove=plants;
        Span(new V(Journey.Route(1127),0,1127),-.179f,41,47,11.4f);
        Span(new V(Journey.Route(1352),0,1352),-.16f,43,55,13.5f);
        Span(new V(-481,42,3351),.394f,128,152,33);
        Span(new V(856,32,3048),-.26f,119,155,32);
        Span(new V(-1680,44,365),.45f,123,167,36);
        Cataract(1008,1,78,25,27);
        Cataract(1071,-1,85,29,27.4f);
        Cataract(1188,-1,103,37,28);
        Cataract(1262,1,78,26,28);
        Cataract(1302,1,104,20,28);
        Cataract(1410,-1,128,43,34);
        Cataract(1501,1,192,36,39);
        Cataract(1558,1,155,31,48);
        for(int k=0;k<19;k++){
            Start();
            float z0=904+k*39;
            for(int j=0;j<82;j++){
                float z=z0+rng.Range(-18,23),side=rng.Int(2)==1?1:-1;
                float off=rng.Range(23,69),x=Journey.Route(z)+side*off;
                V p=land.Point(x,z);p.y=M.Max(p.y,0);
                float r=rng.Range(1.2f,6.5f),h=r*rng.Range(.67f,2.58f);
                if(off>39&&j%3==0){r*=2.19f;h*=3.41f;}
                if(j%9==0&&off>37&&p.y<9){r=12;h=rng.Range(18,52);}
                Boulder(p,new V(r,h,r*1.071f),rng.F()*.79f,r>9?16:9,r>9?16:7,h>7);
                if(h>7&&off-r<30&&r<=1.82f)solids.Add(new Bound(p,r,h));
                if(h>4&&rng.F()<.28f)Sprout(p.Up(h*.94f),rng.Range(.193f,.51f));
            }
            Commit();
        }
        // Scatter scree on exposed slopes, irregular islands and along the river.
        for(int i=-5;i<=5;i++)for(int j=-2;j<=12;j++){
            Start();
            for(int k=0;k<89;k++){
                float x=i*272+rng.Range(-136,136),z=j*278+rng.Range(-139,139);
                if(z<1820&&M.Abs(x-Journey.Route(z))<47)continue;
                float h=land.Sample(x,z);if(h<-5||Site.Reserved(x,z,5))continue;
                float slope=land.Normal(x,z,6).y;
                if(h>5&&slope>.716f&&rng.F()>.12f)continue;
                float r=rng.Range(1.46f,8.86f);
                if(slope<.631f)r*=2.16f;
                if(h<32&&slope>.69f)r*=.56f;
                Boulder(new V(x,h,z),new V(r*.75f,r*rng.Range(.76f,1.91f),r),rng.F()*1.1f,9,6);
            }
            Commit();
        }
        Start();
        for(int i=0;i<94;i++){
            float x=rng.Range(-16,16),z=rng.Range(-7,12);
            if(M.Abs(x)<3.93f)continue;
            float r=rng.Range(.26f,1.43f);
            Boulder(land.Point(x,z).Up(-.21f),new V(r*1.49f,r*.41f,r),rng.F()*2.24f,12,7);
        }
        Commit();
        // River margins, island cobbles and little banks of wild maples.
        for(int j=0;j<14;j++){
            Start();
            for(int i=0;i<142;i++){
                float z=115+51*j+rng.F()*51;
                float river=(148+42*M.Sin(z*.0082f)+22*M.Sin(.018f*z))*M.S(1002,758,z);
                int side=i%2==0?1:-1;
                float offset=rng.Range(14,39),x=river+side*offset;
                float h=land.Sample(x,z);
                if(h<-4.71f||h>9||M.Abs(x-Journey.Route(z))<21)continue;
                V p=new V(x,h,z);
                float r=rng.Range(.54f,2.33f);
                if(i%13==0)r*=1.54f;
                Boulder(p,new V(r,r*rng.Range(.6f,1.61f),r*.919f),rng.F()*1.18f,9,7);
                if(i%8==0&&h>1.34f)grove.TreeAt(x,z,rng.Range(.29f,.61f),rng.Color(0x2d4f36,0xa7a03b),true);
            }
            Commit();
        }
        for(int j=0;j<9;j++){
            Start();
            for(int i=0;i<95;i++){
                float z=89+53*j+rng.F()*52;
                float x=Journey.Route(z)+(i%2==0?1:-1)*rng.Range(24,212);
                float h=land.Sample(x,z);if(h<3||h>80||Site.Reserved(x,z))continue;
                float size=M.S(24,138,M.Abs(x-Journey.Route(z)));
                if(M.N(x*.037f,z*.034f)<.55f)continue;
                V p=new V(x,h,z);
                float r=rng.Range(.38f,2.13f)*(.845f+size);
                if(i%3==0)Boulder(p,new V(r,r*.796f,r*.88f),rng.F()*2.48f,11,7);
                if(i%5==0)grove.TreeAt(x,z,rng.Range(.19f,.542f),rng.Color(0x184831,0x99902f),true);
            }
            Commit();
        }
        Console.WriteLine("Outcrops "+rocks.Count+" falls "+falls.Count);
    }
    public void Draw(Camera cam,int pass,V center,float extent){
        float tan=cam.Tan;
        foreach(Block b in rocks){
            V v=b.p-(pass==0?cam.p:center);float radius=b.radius;
            if(pass==0){
                float z=v.Dot(cam.axis.f);
                if(z<-radius||z>5178+radius||M.Abs(v.Dot(cam.axis.u))>tan*z+1.41f*radius||M.Abs(v.Dot(cam.axis.r))>tan*z*1.778f+1.79f*radius)continue;
            }else if(v.Len>extent*1.95f+radius+167)continue;
            b.batch.Draw(d);
            if(b.foliage!=null&&(!d.Live||pass!=3&&(b.p-cam.p).Len<238+radius))b.foliage.Draw(d);
        }
    }
}