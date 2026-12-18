using System;
using System.Collections.Generic;
using P=System.IntPtr;
unsafe class Cataracts{
    readonly Device d;
    Batch veils;
    P mist,water,flow,cloud,white;
    int count;
    public Cataracts(Device device,Stone rock){
        d=device;
        water=d.Compile("Falls","Pour",true);flow=d.Compile("Falls","Current",false);
        cloud=d.Compile("Falls","Spray",true);white=d.Compile("Falls","SprayLight",false);
        Mesh m=new Mesh();var spray=new List<Instance>();
        Rand r=new Rand(38449);
        foreach(Stone.Fall f in rock.falls){
            V lip=f.p-f.normal*15+V.Y*f.height;
            for(int layer=0;layer<3;layer++){
                int first=m.v.Count;const int n=58,steps=44;
                for(int j=0;j<=steps;j++)for(int i=0;i<=n;i++){
                    float u=i/(float)n,t=j/(float)steps;
                    float q=(u-.5f)*f.width;
                    float chaos=M.N(6.13f*u+layer*.57f,f.p.z+1.22f);
                    float v=15*t+(.6f+layer*.83f+2*chaos)*(.31f+.83f*t);
                    V p=lip+f.axis*q*(1+.23f*t*t)+f.normal*(v-1.35f);
                    p.y+=1.34f+chaos*1.7f-(f.height+4)*t*t;
                    p+=f.normal*(.4f*M.Sin(q*3.4f+t*2.42f)+.7f*chaos);
                    V normal=(V.Y*(1-t)*.28f+f.normal*(t+.01f)).Unit;
                    m.v.Add(new Vertex(p,normal,V.Y,0,u,t,1,layer,f.height,q));
                }
                m.Grid(first,n,steps);
            }
            for(int j=0;j<693;j++){
                V p=f.p+f.axis*r.Range(-f.width*.713f,f.width*.713f)+f.normal*r.Range(-2,6.45f);
                spray.Add(new Instance(p,r.Range(.027f,.128f),f.normal+r.Disc(.53f),0,r.F(),r.F(),r.F(),2));
            }
            for(int j=0;j<153;j++){
                float v=r.F();
                V p=f.p+f.axis*r.Range(-f.width*.637f,f.width*.637f)+f.normal*r.Range(-2.1f,5.71f);
                p.y=r.Range(.42f,2.43f);
                spray.Add(new Instance(p,r.Range(1.14f,6.22f),f.normal,r.F()*M.Tau,v,r.F(),r.F(),j<39?0:1));
            }
        }
        veils=m.Bake(d);count=spray.Count;
        fixed(Instance* s=spray.ToArray())mist=d.Buffer(48*count,1,(P)s);
    }
    public void Draw(){
        d.Programs(water,flow,1);veils.Draw(d);
    }
    public void Haze(){
        d.StateMode(2,1);d.Programs(cloud,white,3);d.Sprites(mist,count);d.StateMode(1,0);
    }
}