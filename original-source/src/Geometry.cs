using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Runtime.CompilerServices;
using P=System.IntPtr;

[StructLayout(LayoutKind.Sequential)]
public struct V {
    public float x,y,z;
    public V(float a,float b,float c){x=a;y=b;z=c;}
    public static V Zero=new V(0,0,0), X=new V(1,0,0),Y=new V(0,1,0),Z=new V(0,0,1);
    public static V operator +(V a,V b){return new V(a.x+b.x,a.y+b.y,a.z+b.z);}
    public static V operator -(V a,V b){return new V(a.x-b.x,a.y-b.y,a.z-b.z);}
    public static V operator -(V a){return new V(-a.x,-a.y,-a.z);}
    public static V operator *(V a,float b){return new V(a.x*b,a.y*b,a.z*b);}
    public static V operator *(float b,V a){return a*b;}
    public static V operator *(V a,V b){return new V(a.x*b.x,a.y*b.y,a.z*b.z);}
    public static V operator /(V a,float b){return a*(1/b);}
    public float Dot(V a){return x*a.x+y*a.y+z*a.z;}
    public V Cross(V a){return new V(y*a.z-z*a.y,z*a.x-x*a.z,x*a.y-y*a.x);}
    public float Len2{get{return x*x+y*y+z*z;}}
    public float Len{get{return (float)Math.Sqrt(Len2);}}
    public V Unit{get{float l=Len2;return l<1e-14f?Y:this*(1f/(float)Math.Sqrt(l));}}
    public V Flat{get{return new V(x,0,z);}}
    public V Up(float dy){return new V(x,y+dy,z);}
    public static V Hex(int rgb){return new V((rgb>>16&255)/255f,(rgb>>8&255)/255f,(rgb&255)/255f);}
    public static V Lerp(V a,V b,float t){return a+(b-a)*t;}
    public override string ToString(){return string.Format("({0:F2}, {1:F2}, {2:F2})",x,y,z);}
}
public struct Axes{
    public V r,u,f;
    public Axes(V forward,V up){
        f=forward.Unit;r=up.Cross(f).Unit;u=f.Cross(r);
    }
    public Axes(float yaw,float pitch,float bank){
        float sy=M.Sin(yaw),cy=M.Cos(yaw),sp=M.Sin(pitch),cp=M.Cos(pitch);
        f=new V(sy*cp,sp,cy*cp);
        V right=new V(cy,0,-sy),up=f.Cross(right);
        r=right*M.Cos(bank)-up*M.Sin(bank);u=f.Cross(r);
    }
    public V Local(float x,float y,float z){return r*x+u*y+f*z;}
    public V Local(V v){return Local(v.x,v.y,v.z);}
}
class Rand{
    uint state;
    public Rand(int seed){state=(uint)seed+137u;}
    public uint Next(){uint x=state;x^=x<<13;x^=x>>17;x^=x<<5;return state=x;}
    public float F(){return (Next()>>8)*(1f/16777216);}
    public float Range(float a,float b){return a+(b-a)*F();}
    public int Int(int n){return (int)(Next()%(uint)n);}
    public V Ring(float rad){float a=F()*M.Tau;return new V(M.Cos(a)*rad,0,M.Sin(a)*rad);}
    public V Disc(float radius){return Ring(M.Root(F())*radius);}
    public V Color(int a,int b){return V.Lerp(V.Hex(a),V.Hex(b),F());}
}
static class M{
    public const float Pi=3.14159265f,Tau=6.28318531f,Deg=Pi/180;
    public static float Sin(float a){return (float)Math.Sin(a);}
    public static float Cos(float a){return (float)Math.Cos(a);}
    public static float Atan(float x,float y){return (float)Math.Atan2(x,y);}
    public static float Root(float a){return (float)Math.Sqrt(a);}
    public static float Pow(float a,float b){return (float)Math.Pow(a,b);}
    public static float Abs(float a){return Math.Abs(a);}
    public static float Sq(float a){return a*a;}
    public static float Sat(float a){return a<0?0:a>1?1:a;}
    public static float Limit(float a,float b,float c){return a<b?b:a>c?c:a;}
    public static float Max(float a,float b){return a>b?a:b;}
    public static float Min(float a,float b){return a<b?a:b;}
    public static float Lerp(float a,float b,float t){return a+(b-a)*t;}
    public static float Cub(float x){return x*x*(3-2*x);}
    public static float S(float a,float b,float x){return Cub(Sat((x-a)/(b-a)));}
    public static float Window(float a,float b,float c,float d,float x){return S(a,b,x)*S(d,c,x);}
    public static float Bell(float x){return (float)Math.Exp(-x*x);}
    public static float Herm(float a,float b,float m0,float m1,float t){
        return a+t*(m0+t*(3*(b-a)-2*m0-m1+t*(2*(a-b)+m0+m1)));
    }
    public static float Wrap(float a){return a-Tau*(float)Math.Floor((a+Pi)/Tau);}
    public static float Damp(float a,float target,float speed,float dt){return Lerp(a,target,1-(float)Math.Exp(-speed*dt));}
    public static uint Hash(uint x){
        x^=x>>16;x*=0x7feb352du;x^=x>>15;x*=0x846ca68bu;x^=x>>16;return x;
    }
    public static float R(int x,int y){return (Hash((uint)x*0x96de1b17u+(uint)y*0x236847adu)>>8)*(1f/16777216);}
    // Smooth value noise, consistently seeded across the world and all tools.
    public static float N(float x,float y){
        int i=(int)Math.Floor(x),j=(int)Math.Floor(y);
        float a=Cub(x-i),b=Cub(y-j);
        return Lerp(Lerp(R(i,j),R(i+1,j),a),Lerp(R(i,j+1),R(i+1,j+1),a),b);
    }
    public static float Fb(float x,float y){
        return .535f*N(x,y)+.266f*N(1.56f*x+1.33f*y,1.56f*y-1.33f*x)+.132f*N(4.16f*y,-4.16f*x)+.067f*N(x*8.1f,y*8.1f);
    }
}
[StructLayout(LayoutKind.Sequential)]
struct Vertex{
    public V p; public float mat;
    public V n; public float ao;
    public V col; public float par;
    public float s,t,a,b;
    public Vertex(V pos,V normal,V color,int material=0,float u=0,float v=0,float occlusion=1,float tag=0,float aux=0,float aux2=0){
        p=pos;mat=material;n=normal;ao=occlusion;col=color;par=tag;s=u;t=v;a=aux;b=aux2;
    }
}
[StructLayout(LayoutKind.Sequential)]
struct Instance{
    public V p;public float size;
    public V col;public float angle;
    public float a,b,c,d;
    public Instance(V pos,float scale,V color,float rot,float x=0,float y=0,float z=0,float w=0){
        p=pos;size=scale;col=color;angle=rot;a=x;b=y;c=z;d=w;
    }
}
unsafe class Batch{
    public P vb,ib;public int count;
    public Batch(Device device,Vertex[] v,int[] i,bool dynamic=false){
        fixed(Vertex* a=v)fixed(int* b=i){
            vb=device.Buffer(v.Length*64,1,dynamic?P.Zero:(P)a,dynamic);
            ib=device.Buffer(i.Length*4,2,dynamic?P.Zero:(P)b,dynamic);
        }
        count=i.Length;
    }
    public void Update(Device device,Vertex[] v,int nv,int[] i,int ni){
        fixed(Vertex* a=v)fixed(int* b=i){device.Upload(vb,(P)a,64*nv);device.Upload(ib,(P)b,4*ni);}count=ni;
    }
    public void Draw(Device d){if(count>0)d.Draw(vb,ib,count);}
}
class Mesh{
    public List<Vertex> v=new List<Vertex>();
    public List<int> ids=new List<int>();
    public void Tri(int a,int b,int c){ids.Add(a);ids.Add(b);ids.Add(c);}
    public void Quad(int a,int b,int c,int d){Tri(a,b,c);Tri(a,c,d);}
    public void Grid(int first,int nx,int ny){
        for(int y=0;y<ny;y++)for(int x=0;x<nx;x++){
            int i=first+y*(nx+1)+x;Quad(i,i+nx+1,i+nx+2,i+1);
        }
    }
    public void Face(V a,V b,V c,V d,V col,int material,float tag=0){
        V n=(b-a).Cross(d-a).Unit;int q=v.Count;
        v.Add(new Vertex(a,n,col,material,0,0,1,tag));v.Add(new Vertex(b,n,col,material,1,0,1,tag));
        v.Add(new Vertex(c,n,col,material,1,1,1,tag));v.Add(new Vertex(d,n,col,material,0,1,1,tag));Quad(q,q+1,q+2,q+3);
    }
    public Batch Bake(Device device){return v.Count==0?null:new Batch(device,v.ToArray(),ids.ToArray());}
}
