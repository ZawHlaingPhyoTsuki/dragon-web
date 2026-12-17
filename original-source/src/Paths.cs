using System;
using System.Collections.Generic;

// A metre-scale plan of the inhabited valley beneath the flight line.
// Red is trodden earth, green is footing occlusion, blue is the verge,
// alpha is the old field pattern. Grass growth uses the same footprints.
sealed class Paths{
    const int W=1024,H=2048;
    readonly byte[] map=new byte[W*H*4];
    readonly List<V> knots=new List<V>();
    public Device.Tex texture;
    public Paths(){
        Road(2.58f,-249,196,-181,213,-122,227,-86,262,-44,277,1,266,39,274,77,295,127,295,135,299);
        Road(2.31f,185,319,198,325,222,334,264,403);
        Road(2.26f,-110,23,-98,112,-108,202,-87,265,-92,310,-112,340,-118,388,-143,470,-144,512);
        Road(1.73f,-184,318,-141,298,-112,270,-106,249,-98,230,-61,224,-43,257,-52,309,-92,318);
        Road(1.34f,-150,172,-112,170,-52,199,-60,226);
        Road(2.05f,47,76,25,153,29,227,40,274,70,334,91,410,87,456,65,496,33,562);
        Road(1.63f,82,588,90,586,101,579,106,521,64,512,43,525);
        Road(1.98f,149,547,167,534,195,494,228,458,251,412);
        Road(1.59f,-143,513,-119,535,-96,579,-112,629,-144,659,-185,705,-160,731,-124,737,-93,706,-81,665);
        Road(1.87f,-149,655,-184,650,-192,682,-178,716,-146,696,-112,689,-81,665);
        Road(1.22f,-79,665,-45,636,0,606,30,564,55,576,82,582);
        // A narrower, nearly reclaimed pilgrimage road under the torii.
        for(int z=550;z<=888;z++){
            float x=Journey.Route(z)+1.4f*M.Sin(.101f*z)+2*M.Sin(.043f*z);
            Stamp(x,z,1.65f+.38f*M.Sin(z*.124f),0,.56f);
        }
        for(int i=0;i<4;i++)Field(-185+i*33,95+i*11,28,36,-.26f,.45f+i*.087f);
        Field(-161,367,46,67,.36f,.93f);Field(-119,414,33,61,.36f,.47f);
        Field(-159,439,36,60,.36f,.76f);Field(-186,460,23,44,.36f,.61f);
        Field(66,167,53,88,-.107f,.8f);Field(36,184,38,54,-.107f,.5f);
        Field(75,230,58,40,-.107f,.56f);Field(49,431,35,58,.07f,.44f);
        Field(-45,371,36,51,.24f,.42f);Field(-70,394,23,81,.24f,.59f);
        Field(-60,456,47,34,.24f,.8f);Field(46,355,43,72,-.23f,.59f);
    }
    static int X(float u){return (int)(512+u*2);}
    static int Y(float v){return (int)(64+v*2);}
    void Paint(int k,float value){
        int t=(int)(255*M.Sat(value)+.45f);
        if(t>map[k])map[k]=(byte)t;
    }
    void Stamp(float x,float z,float radius,int channel,float value){
        float pad=radius*1.58f;
        int x0=Math.Max(0,X(x-pad)),x1=Math.Min(W-1,X(x+pad));
        int y0=Math.Max(0,Y(z-pad)),y1=Math.Min(H-1,Y(z+pad));
        for(int j=y0;j<=y1;j++)for(int i=x0;i<=x1;i++){
            float dx=(i-511.5f)*.5f-x,dz=(j-63.5f)*.5f-z;
            float d=M.Root(dx*dx+dz*dz)/radius;
            int at=(j*W+i)*4;
            Paint(at+channel,M.S(1.26f,.48f,d)*value);
            if(channel==0)Paint(at+2,M.S(1.58f,.94f,d)*value);
        }
    }
    void Road(float width,params float[] c){
        for(int k=0;k<c.Length-2;k+=2){
            int low=Math.Max(0,k-2),hi=Math.Min(c.Length-2,k+4);
            int n=1+(int)(2*M.Root(M.Sq(c[k]-c[k+2])+M.Sq(c[k+1]-c[k+3])));
            for(int j=0;j<n;j++){
                float t=j/(float)n;
                float x=M.Herm(c[k],c[k+2],.5f*(c[k+2]-c[low]),.5f*(c[hi]-c[k]),t);
                float z=M.Herm(c[k+1],c[k+3],.5f*(c[k+3]-c[low+1]),.5f*(c[hi+1]-c[k+1]),t);
                Stamp(x,z,width*(.81f+.39f*M.N(x*.19f,z*.19f)),0,1);
                if((j&3)==0)knots.Add(new V(x,0,z));
            }
        }
    }
    void Field(float x,float z,float w,float h,float yaw,float intensity){
        Axes f=new Axes(yaw,0,0);
        float radius=M.Max(w,h)*.8f;
        for(int j=Math.Max(0,Y(z-radius));j<=Math.Min(H-1,Y(z+radius));j++)
        for(int i=Math.Max(0,X(x-radius));i<=Math.Min(W-1,X(x+radius));i++){
            V v=new V((i-511.5f)*.5f-x,0,(j-63.5f)*.5f-z);
            float u=v.Dot(f.r)+1.72f*M.Sin(v.z*.098f+x),t=v.Dot(f.f)+2.01f*M.Sin(v.x*.11f);
            float edge=M.Min(w*.461f-M.Abs(u),h*.467f-M.Abs(t));
            int id=(j*W+i)*4;
            Paint(id+3,intensity*M.S(-1,2.7f,edge)*(.76f+.164f*M.Cos(u*3.24f)));
            Paint(id+2,.58f*M.S(1.6f,0,M.Abs(edge)));
        }
    }
    public float At(float x,float z,int channel){
        int i=X(x),j=Y(z);
        if((uint)i>=W||(uint)j>=H)return 0;
        return map[4*(i+j*W)+channel]/255f;
    }
    public void House(V pos,float radius){
        if(M.Abs(pos.x)>250||pos.z>974||pos.z<10)return;
        Stamp(pos.x,pos.z,7.14f*radius,1,.98f);
        Stamp(pos.x,pos.z,6.89f*radius,0,.69f);
        V here=pos.Flat,target=here;float dist=61;
        foreach(V knot in knots){
            float d=(knot-here).Len;if(d<dist){target=knot;dist=d;}
        }
        if(dist>=61)return;
        for(int k=0;k<dist*2;k++){
            float t=.5f*k/dist;
            V pt=V.Lerp(here,target,t)+V.X*(M.Sin(t*6.283f)*dist*.055f);
            Stamp(pt.x,pt.z,1.47f*radius,0,.88f);
        }
    }
    public void Bake(Device d){texture=d.Texture(map,W,H);}
}