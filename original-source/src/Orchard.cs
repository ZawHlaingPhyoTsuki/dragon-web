using System;
sealed partial class Kingdom{
    void Timberwork(bool broken){
        if(origin.z>980||origin.z<110)return;
        Rand knot=new Rand((int)(origin.z*619+origin.x*211));
        for(int sign=-1;sign<=1;sign+=2){
            Block(sign*4.791f,2.47f,0,.13f,1.86f,3.11f,Shutter,9);
            Block(sign*5.086f,3.71f,0,.36f,.25f,7.68f,Timber);
            Block(sign*4.929f,1.52f,0,.327f,.171f,3.9f,Timber);
            Block(0,3.793f,sign*3.273f,10.99f,.35f,.451f,Timber);
            for(int ix=-2;ix<=2;ix++)Block(sign*4.865f,2.31f,ix*1.46f,.24f,3.87f,.202f,Timber);
            for(int j=0;j<6;j++){
                Block(sign*4.83f,.78f+j*.122f,0,.163f,.089f,5.907f,Timber);
                Block(0,.78f+j*.122f,sign*3.018f,9.695f,.089f,.164f,Timber);
            }
            Block(0,1.786f,sign*3.167f,.216f,2.8f,.19f,Timber);
            for(int j=0;j<4;j++){
                Block(0,.562f-j*.185f,sign*(4.31f+j*.307f),3.761f,.228f,.637f,Stone,2);
            }
            if(sign<0&&knot.F()>.42f){
                V start=new V(-2.1f,3.997f,-3.569f);
                m.Beam(start,start+V.X*4.26f,.077f,Timber,5);
                for(int j=0;j<6;j++){
                    if(broken&&j==3)continue;
                    Flag(start+V.X*(.352f+j*.704f),.647f,knot.Range(.61f,.954f));
                }
            }
        }
        if(knot.F()<.543f){
            float x=knot.F()<.5f?-6.69f:6.69f;
            Block(x,1.1f,.71f,4.37f,3.34f,4.1f,broken?Stone*.8f:Timber,5);
            for(int j=0;j<12;j++){
                float h=3.51f-.123f*j;
                Block(x,h,-1.94f+j*.424f,5.02f,.14f,.472f,Roof,6);
            }
        }
        if(broken){
            // Boarded windows and a sagging, moss-darkened rack.
            m.Beam(new V(-1.81f,1.14f,-3.35f),new V(1.9f,3.51f,-3.35f),.177f,Timber,5,5);
            m.Beam(new V(-1.41f,3.46f,-3.29f),new V(1.89f,1.26f,-3.26f),.169f,Timber,5,5);
            for(int i=0;i<12;i++)Block(6.93f,knot.Range(.31f,.82f),knot.Range(-2.94f,2.69f),knot.Range(.71f,3.22f),.27f,.49f,Timber);
        }
        for(int i=0;i<2;i++){
            float rx=(i==0?-1:1)*knot.Range(5.8f,7.93f);
            if(knot.F()<.21f)continue;
            V last=V.Zero;
            for(int j=0;j<=7;j++){
                V pt=new V(rx,0,-7.27f+j*1.876f);V at=origin+ax.Local(pt)*scale;
                pt.y=(land.Sample(at.x,at.z)-origin.y)/scale;
                float h=knot.Range(.91f,1.71f);
                if(!broken||j!=5){
                    m.Beam(pt.Up(-.31f),pt.Up(h),.132f,Timber,5,6);
                    if(j>0){
                        m.Beam(last.Up(1.03f),pt.Up(1.03f),.116f,Lacquer*.857f,5,5);
                        m.Beam(last.Up(.52f),pt.Up(.52f),.07f,Timber,5,5);
                    }
                }
                last=pt;
            }
        }
    }
    void Terrace(float x,float z,float length,float heading){
        Begin(land.Point(x,z),heading,1);V last=V.Zero;
        Rand seed=new Rand((int)(z*10));
        for(int i=0;i<=length;i++){
            V p=new V(.84f*M.Sin(.15f*i)+.113f*M.Cos(.27f*i),0,i);
            V q=origin+ax.Local(p);
            p.y=land.Sample(q.x,q.z)-origin.y;
            if(i>0){
                for(int j=0;j<3;j++){
                    if(j==2&&i%12>8)continue;
                    V dx=(p-last)*seed.Range(.49f,.65f);
                    m.Box((p+last)*.5f+new V(seed.Range(-.09f,.08f),.367f*j+.056f,0),V.X*(.57f-.12f*j),V.Y*seed.Range(.183f,.254f),dx,Stone*seed.Range(.57f,1.08f),2);
                }
            }
            if(i%6==0)m.Beam(p,p.Up(1.4f),.156f,Timber,5,6);
            last=p;
        }
        End();
    }
    void Orchards(){
        Terrace(-54,330,51,.229f);
        Terrace(-167,316,72,.38f);
        Terrace(-87,353,55,.27f);
        Terrace(-83,120,67,-.26f);
        Terrace(16,147,61,-.156f);
        Terrace(55,124,79,-.156f);
        Terrace(82,155,73,-.132f);
        Terrace(26,322,64,-.211f);
        Terrace(32,399,61,.085f);
    }
}