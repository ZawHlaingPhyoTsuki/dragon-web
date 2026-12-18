using System;
using P=System.IntPtr;

// A river bird with swept feet, a long throat and separate dark primary feathers.
unsafe sealed class Herons{
    readonly Device d;readonly Land land;
    P soar,shade,flight;
    Batch bird;
    Instance[] birds=new Instance[72];int count;
    static V pearl=V.Hex(0xf5eece),ink=V.Hex(0x21202a);
    static Batch Body(Device d){
        Shapes m=new Shapes();
        V c=new V(0,.03f,.06f);
        m.Tube(new V(0,.037f,-.671f),c.Up(.071f),new V(0,.038f,.306f),.033f,.158f,pearl,1,6,8);
        m.Tube(new V(0,.038f,.306f),new V(0,.009f,.502f),new V(0,.174f,.636f),.163f,.047f,pearl,1);
        m.Tube(new V(0,.174f,.636f),new V(0,.263f,.87f),new V(0,.241f,1.07f),.054f,.083f,ink,1);
        m.Tube(new V(0,.253f,.968f),new V(0,.352f,1.14f),new V(0,.249f,1.212f),.085f,.047f,pearl,1);
        m.Tube(new V(0,.253f,1.16f),new V(0,.23f,1.37f),new V(0,.211f,1.61f),.047f,.003f,V.Hex(0xd7904c),1);
        for(int side=-1;side<=1;side+=2){
            m.Beam(new V(side*.043f,-.04f,-.24f),new V(side*.094f,-.091f,-1.132f),.016f,ink,1,4);
            int start=m.v.Count;
            const int along=15;
            for(int j=0;j<=along;j++){
                float f=j/(float)along;
                float x=.048f+1.34f*f;
                float y=.08f+.133f*M.Sin(f*2.96f);
                float edge=.31f+.19f*M.Sin(f*2.84f)-.342f*f*f;
                float wide=.74f-.26f*f;
                for(int i=0;i<=3;i++){
                    float q=i/3f;
                    V p=new V(side*x,y+.107f*M.Sin(q*M.Pi),edge-q*wide);
                    V color=V.Lerp(pearl,ink,M.S(.562f,.88f,q*.62f+f*.49f));
                    m.v.Add(new Vertex(p,new V(side*f*.22f,1,.36f*(.43f-q)).Unit,color,2,f,q));
                }
            }
            m.Grid(start,3,along);
            for(int j=0;j<14;j++){
                float f=j/13f;
                V wing=new V(side*1.18f,.157f,.149f-f*.326f);
                V tip=new V(side*(1.91f-.551f*f*f),-.073f+.145f*f,.007f-.677f*f);
                V r=new V(side*.041f,0,.054f);
                int n=m.v.Count;
                V middle=V.Lerp(wing,tip,.68f);
                m.v.Add(new Vertex(wing,V.Y,ink,2,0,0));
                m.v.Add(new Vertex(middle+r,V.Y,ink,2,1,0));
                m.v.Add(new Vertex(tip,V.Y,ink,2,1,1));
                m.v.Add(new Vertex(middle-r,V.Y,ink,2,0,1));
                m.Quad(n,n+1,n+2,n+3);
            }
        }
        return m.Bake(d);
    }
    public Herons(Device dev,Land l){
        d=dev;land=l;bird=Body(d);
        soar=d.Compile("Plume","Soar",true,7);shade=d.Compile("Plume","Eider",false);
        flight=d.Buffer(48*birds.Length,1,P.Zero,true);
    }
    void Group(float t,int seed,V anchor,float cue,float yaw,float radius,float speed,float size,int number,Pose hero){
        Rand r=new Rand(seed);
        float phase=(t-cue)*speed/radius;
        Axes refFrame=new Axes(yaw,0,0);
        V pivot=anchor+refFrame.f*M.Sin(phase)*radius+refFrame.r*(1-M.Cos(phase))*radius;
        Axes ax=new Axes(yaw+phase,0,0);
        for(int i=0;i<number;i++){
            float side=i==0?0:((i%2==0)?1:-1)*((i+1)/2);
            V loc=pivot+ax.Local(side*r.Range(4.17f,6.16f),r.Range(-1.33f,2.23f),-M.Abs(side)*r.Range(3.03f,5.641f))*size;
            float f=r.F();
            loc+=ax.r*(1.41f*M.Sin(1.12f*t+3.57f*i));
            loc.y+=2.133f*M.Sin(.68f*t+f*3)+.214f*M.Sin(1.65f*t+i);
            loc.y=M.Max(land.Floor(loc)+19.2f,loc.y);
            float avoid=M.S(56,8,(loc-hero.p).Len);
            loc.y+=avoid*11.5f;
            float beat=6.21f*t+f*8;
            float glide=M.S(-.26f,.719f,M.Sin(t*1.24f+f*2+seed));
            birds[count++]=new Instance(loc,r.Range(.78f,1.122f)*size,r.Color(0xede7df,0xfff8ec),yaw+phase+.073f*M.Sin(t*1.64f+i),
                beat,glide,.119f*M.Cos(t*1.192f+i),.16f*M.Sin(t*.77f+f));
        }
    }
    public void Prepare(Pose a){
        count=0;
        Group(a.time,1,new V(26,204,116),1.63f,1.13f,231,14.33f,1.18f,7,a);
        Group(a.time,13,new V(21,24,427),9.18f,1.05f,158,17.4f,.776f,5,a);
        Group(a.time,15,new V(262,708,2466),42.5f,1.46f,351,19.57f,1.47f,9,a);
        Group(a.time,21,new V(433,177,3260),42,-.22f,183,15,1.34f,7,a);
        Group(a.time,8,new V(-315,237,1032),14,-1.08f,212,16.21f,1,5,a);
        fixed(Instance* data=birds)d.Upload(flight,(P)data,count*48);
    }
    public void Draw(int pass){
        if(pass==3)return;
        d.Programs(soar,pass==0?shade:P.Zero,2);
        d.Instances(bird.vb,bird.ib,bird.count,flight,count);
    }
}