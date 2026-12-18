using System;
using System.Collections.Generic;
sealed partial class Kingdom{
    // The emblem on gates and banners echoes two fans of feathered river reeds.
    void Crest(V c,float size,float dir){
        V f=V.Z*dir;
        for(int side=-1;side<=1;side+=2){
            float s=side*size;
            V basePt=c-V.Y*size*.436f;
            m.Tube(basePt,c+V.X*s*.592f,c+V.Y*size*.768f,.069f*size,.025f*size,Gold,7,9,7);
            for(int j=0;j<4;j++){
                V start=basePt+new V(s*(.13f+j*.046f),size*(.04f+j*.16f),0);
                V end=c+new V(s*(1-.157f*j),size*(.134f+.246f*j),0);
                m.Tube(start,start+new V(s*.38f,size*(-.12f+.032f*j),0),end,.087f*size,.012f*size,Gold,7,8,5);
            }
        }
        m.Box(c,V.X*.134f*size+V.Y*.225f*size,V.Y*.225f*size-V.X*.134f*size,f*.08f*size,Gold,7);
        m.Tube(c-V.Y*.415f*size,c-V.Y*.648f*size,c-V.Y*.96f*size,.089f*size,.01f*size,Gold,7,4,6);
    }
    void Gable(V c,V right,V front,float w,float h){
        V a=c-right*w,b=c+right*w,top=c.Up(h);
        V n=front.Unit;int start=m.v.Count;
        m.v.Add(new Vertex(a,n,Lime,8));m.v.Add(new Vertex(top,n,Lime,8));m.v.Add(new Vertex(b,n,Lime,8));m.Tri(start,start+1,start+2);
        m.Beam(a,b,.24f,Lacquer);m.Beam(c,top,.21f,Timber);
        for(int sign=-1;sign<=1;sign+=2){
            V arm=right*sign;
            for(int j=1;j<=4;j++){
                V p=c+arm*(w*j/5);
                m.Beam(p,p.Up(h*(1-j*.2f)),.092f,Lacquer);
            }
            V prev=top;
            for(int j=1;j<=9;j++){
                float t=j/9f;
                V q=top+arm*t*(w+.67f)-V.Y*h*t*(1.7f-.7f*t);
                m.Box((prev+q)*.5f-front*1.76f,(q-prev)*.582f,V.Y*.253f,front*2.37f,Jade*.664f,6);
                m.Beam(prev+front*.592f,q+front*.592f,.201f,Roof,6,7);
                m.Beam(prev+front*.66f-V.Y*.209f,q+front*.66f-V.Y*.209f,.061f,Gold,7,6);
                prev=q;
            }
        }
    }
    void Keep(Site site){
        V center=new V(site.x,site.h-.4f,site.z);
        Begin(center,site.yaw,site.size);
        float span=site.rad/site.size;
        Block(0,-4.68f,0,33,10.3f,27,Stone,2);
        for(int j=0;j<18;j++){
            float w=32.61f-j*.334f;
            Block(0,.47f+j*.283f,0,w,.34f,w*.812f,j%4==1?Stone*.74f:Stone,2);
            Block(0,.36f+j*.282f,-18.4f+j*.446f,6.7f,.3f,1.23f,Lime*.82f,2);
        }
        for(int s=-1;s<=1;s+=2){
            Rails(new V(3.4f*s,.25f,-18.69f),new V(3.4f*s,5.13f,-10.91f),12,1,true);
            for(int j=0;j<6;j++){
                Block(s*(13.6f+.61f*j),-1.1f,0,1.02f,9-j*.41f,16,Stone,2);
            }
        }
        float y=5.2f;
        for(int level=0;level<5;level++){
            float x=12.39f-level*1.56f,z=x*.765f;
            float height=level==4?6.87f:level==0?6.42f:5.7f;
            V walls=level==0?Timber:level==4?Lacquer:Lime;
            Block(0,y+.41f,0,2*x+3,.89f,2*z+3,Lacquer);
            Block(0,y+height*.5f,0,2*x,height,2*z,walls,8);
            for(int side=0;side<4;side++){
                V u=side==0?V.X:side==1?V.Z:side==2?-V.X:-V.Z;
                V o=u.Cross(V.Y);
                float width=side%2==0?x:z,front=side%2==0?z:x;
                V c=V.Y*y+o*(front+.11f);
                int n=2*(int)(width*.43f)+1;
                for(int i=0;i<=n;i++){
                    float offset=(i*2f/n-1)*width;
                    V p=c+u*offset+o*.09f;
                    if(i<n){
                        V window=p+u*(width/n)-o*.04f;
                        m.Box(window.Up(.56f*height),u*(width/n*.73f),V.Y*(height*(level==0?.37f:.217f)),o*.134f,Shutter,9);
                        m.Box(window.Up(.326f*height),u*(width/n*.85f),V.Y*.127f,o*.45f,Timber);
                    }
                    m.Beam(p,p.Up(height),.177f,level==0?Vermilion:Timber,5,6);
                    m.Box(p.Up(height-.53f),u*.572f,V.Y*.34f,o*.764f,Lacquer);
                    m.Box(p.Up(height-.184f),u*.833f,V.Y*.139f,o*1.1f,Vermilion);
                    m.Box(p.Up(height-.81f),u*.48f,V.Y*.065f,o*.89f,Gold,7);
                }
                Rails(c-u*(width+1.06f)+o*1.11f+V.Y*.66f,c+u*(width+1.06f)+o*1.11f+V.Y*.66f,n*2,1.12f);
                if(level==0&&side%2==0)Gable(c.Up(height+.05f)+o*4.81f,u,o,5.11f,4.11f);
                if(level==2)Gable(c.Up(height+.05f)+o*4.81f,u,o,4.61f,3.82f);
            }
            Eaves(y+height,x+3.51f,z+3.51f,level==4?6.33f:4.68f,level%2==0?Roof:Jade*.66f,true);
            if(level==1||level==3){
                for(int s=-1;s<=1;s+=2){
                    float dx=s*(x+.98f);
                    m.Beam(new V(dx-1.22f,y+height-.5f,-z-2.16f),new V(dx+1.22f,y+height-.5f,-z-2.16f),.101f,Gold,7,6);
                    Flag(new V(dx,y+height-.55f,-z-2.16f),2.16f,7.92f);
                }
            }
            y+=height+2.53f;
        }
        for(int s=-1;s<=1;s+=2){
            V p=new V(s*2.7f,y+3.8f,0);
            m.Tube(p,p+new V(1.99f*s,0,0),p+new V(1.44f*s,3,0),.649f,.082f,Gold,7,12,8);
            m.Tube(p.Up(.673f),p+new V(.823f*s,1.11f,0),p+new V(.47f*s,2.68f,0),.33f,.011f,Gold,7,8,7);
        }
        End();solids.Add(new Bound(center,site.size*13.73f,site.size*(y+5)));
        // Perimeter galleries, four corner towers and an open foregate.
        float radius=M.Max(18.4f,span*.854f);
        for(int side=0;side<4;side++){
            float a=site.yaw+side*M.Pi*.5f;
            Axes local=new Axes(a,0,0);
            V wall=center-local.f*radius*site.size;
            Begin(wall,a,site.size);
            for(int s=-1;s<=1;s+=2){
                float gap=side==0?2.24f:0;
                Block(s*(radius+gap)*.5f,-2.84f,0,radius-gap,11.41f,1.6f,Stone,2);
                Block(s*(radius+gap)*.5f,3.12f,0,radius-gap,.84f,1.94f,Lime,8);
                Block(s*(radius+gap)*.5f,3.73f,0,radius-gap,.46f,2.4f,Roof,6);
            }
            if(side==0){
                Block(0,4.7f,0,8.34f,3,3.76f,Lacquer);
                Block(0,4.83f,-1.92f,6.73f,1.89f,.17f,Shutter,9);
                Eaves(6.18f,5.67f,3.49f,2.08f,Roof,true);
            }
            End();
            V outpost=wall+local.r*(radius*site.size);
            Begin(outpost,a,site.size*.88f);
            Block(0,-3.28f,0,8.51f,15.5f,8.51f,Stone,2);
            for(int j=0;j<2;j++){
                Block(0,6.11f+j*4.64f,0,7-j*1.18f,4.84f,7-j*1.18f,Lime,8);
                Block(0,6.3f+j*4.64f,0,7.21f-j*1.18f,1.36f,7.21f-j*1.18f,Shutter,9);
                Eaves(8.39f+j*4.64f,5.52f-.86f*j,5.52f-.86f*j,2.76f,Roof,false);
            }
            End();
            solids.Add(new Bound(outpost,4.49f*site.size,15.2f*site.size));
        }
    }
}