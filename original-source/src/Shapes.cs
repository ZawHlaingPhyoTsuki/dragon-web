using System;
using System.Collections.Generic;
class Shapes:Mesh{
    public static V Mix(V a,V b,V c,float t){return V.Lerp(V.Lerp(a,b,t),V.Lerp(b,c,t),t);}
    public void Tube(V from,V bend,V to,float thick,float thin,V col,int mat,int steps=6,int sides=8,float warp=0){
        int start=v.Count;
        V axis=(bend-from).Unit;V r=(M.Abs(axis.y)<.85f?V.Y:V.X).Cross(axis).Unit;
        for(int i=0;i<=steps;i++){
            float q=(float)i/steps;V c=Mix(from,bend,to,q);
            axis=V.Lerp(bend-from,to-bend,q).Unit;
            V u=axis.Cross(r).Unit;r=u.Cross(axis).Unit;
            float rad=M.Lerp(thick,thin,q);
            for(int j=0;j<=sides;j++){
                float a=M.Tau*j/sides;
                V n=r*M.Sin(a)+u*M.Cos(a);
                V p=c+n*rad*(1+warp*(M.Sin(3*a+.52f*i)+.41f*M.Sin(5*a-.7f*i)));
                v.Add(new Vertex(p,n,col,mat,(float)j/sides,q,.94f));
            }
        }
        Grid(start,sides,steps);
    }
    public void Beam(V from,V to,float radius,V col,int mat=5,int sides=8){
        Tube(from,(from+to)*.5f,to,radius,radius,col,mat,1,sides);
    }
    public void Box(V c,V x,V y,V z,V col,int mat=5){
        Face(c-x+y-z,c-x+y+z,c+x+y+z,c+x+y-z,col,mat);
        Face(c+x-y-z,c+x-y+z,c-x-y+z,c-x-y-z,col*.71f,mat);
        Face(c-x-y-z,c-x+y-z,c+x+y-z,c+x-y-z,col,mat);
        Face(c+x-y+z,c+x+y+z,c-x+y+z,c-x-y+z,col,mat);
        Face(c-x-y+z,c-x+y+z,c-x+y-z,c-x-y-z,col,mat);
        Face(c+x-y-z,c+x+y-z,c+x+y+z,c+x-y+z,col,mat);
    }
    public void Brick(V c,V size,V col,int mat=5){Box(c,V.X*size.x*.5f,V.Y*size.y*.5f,V.Z*size.z*.5f,col,mat);}
}