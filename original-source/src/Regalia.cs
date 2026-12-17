using System;
sealed partial class Wyrm{
    // Thin weathered membranes between the hornlets flex independently of
    // the armour. Long cheek plumes stream back past the shoulders.
    void Regalia(){
        for(int s=-1;s<=1;s+=2){
            for(int row=0;row<3;row++){
                int first=nv;
                V anchor=H(s*(.49f+.085f*row),.409f-.219f*row,-.368f);
                for(int i=0;i<=26;i++){
                    float u=i/26f;
                    float curl=t*(2.66f+row*.207f)-u*5.47f+s*.62f;
                    float extension=.86f+.14f*a.wind;
                    float side=.35f*M.Sin(2.7f*u)+u*(1.103f+.228f*row+.25f*M.Sin(curl));
                    float swept=u*(4.071f-.57f*row)*extension;
                    V pos=anchor+new V(s*side-u*u*a.turn*.75f,u*(.913f-.66f*row+.402f*M.Cos(curl+row*.5f)-.31f*rest),-swept);
                    V dir=new V(s*.65f,1+.32f*M.Sin(curl*1.62f),.1f).Unit;
                    float width=(.157f-row*.016f)*(1-u)*(.89f+.35f*M.Sin(3.14f*u))+.004f;
                    for(int j=-1;j<=1;j++){
                        V x=pos+dir*(width*j)+V.X*(s*.049f*(1-M.Abs(j)));
                        V norm=new V(s*.69f,-.43f+.35f*j,.13f).Unit;
                        Add(x,norm,Jade,30,(j+1)*.5f,u,.94f,row);
                    }
                }
                Grid(first,2,26);
            }
            for(int j=0;j<11;j++){
                int b=88+j*2;
                V start=body[b]+axes[b].Local(s*width[b]*.74f,height[b]*.556f,.01f);
                V tip=start+new V(s*(.71f+.124f*M.Cos(t*2.36f+j*.47f)),.22f+.49f*j/11f,-1.023f+.07f*M.Sin(j));
                Arc(start,V.Lerp(start,tip,.46f).Up(.218f),tip,.121f,.143f,.009f,Blue,j%3==0?Gild:Aqua,Scute,5,6,.545f);
            }
            for(int j=10;j<66;j+=3){
                Axes frame=axes[j];
                float scale=M.S(4,37,j);
                V p=body[j]+frame.Local(s*width[j]*.945f,height[j]*.281f,0);
                V tip=p+frame.Local(s*(.27f+.071f*M.Sin(j))*(.54f+.64f*scale),.041f,-.41f-.378f*scale);
                Arc(p,V.Lerp(p,tip,.48f).Up(.11f),tip,.047f+.098f*scale,.147f*scale,.004f,Dark,j%2==0?Gild:Jade,Scute,6,7,.647f);
            }
            // Fine swept side fins affect the outline even at chase distance.
            for(int row=0;row<3;row++){
                int first=nv;
                for(int j=0;j<=11;j++){
                    int b=4+row*6+j;
                    float q=j/11f,r=M.Pow(M.Max(0,M.Sin(q*M.Pi)),.717f);
                    V root=body[b]+axes[b].r*(width[b]*s*.85f);
                    V tip=root+axes[b].Local(s*(.94f-.158f*row)*r,(.34f+M.Sin(t*4.36f+j*.174f+row)*.136f)*r,-(1.8f-.17f*row)*r);
                    for(int i=0;i<=4;i++){
                        float f=i*.25f;
                        Add(V.Lerp(root,tip,f).Up(.077f*r*M.Sin(f*M.Pi)),axes[b].u,Blue,29,q,f,.93f);
                    }
                }
                Grid(first,4,11);
            }
        }
    }
    void Pinions(int s){
        // Rows of tapering shields protect each leading edge. Their roots
        // follow the same joint function as the digits and membrane.
        for(int j=0;j<21;j++){
            float u=.154f+j*.083f;
            V root=Digit(u,.032f,s);
            V tip=Digit(u+.134f,.183f+.06f*M.Sin(j*.31f),s);
            float h=.156f+.143f*M.S(1.78f,.293f,u);
            root.y+=h;tip.y+=.045f;
            V curve=V.Lerp(root,tip,.375f).Up(.167f+.063f*M.Cos(t*2.45f-.137f*j));
            Arc(root,curve,tip,.138f,.23f,.011f,j%2==1?Blue:HideBlue,j%5==0?Ivory:Aqua,Scute,6,7,.486f);
        }
        for(int k=1;k<6;k++){
            V baseTip=Digit(k,1,s),last=Digit(k,.94f,s);
            V sweep=(baseTip-last).Unit;
            float len=.334f+.411f*M.Sin(k*M.Pi/6);
            V tip=baseTip+sweep*len+V.Y*(.143f+.133f*M.Sin(t*5.07f-k*.41f));
            Arc(last,baseTip+sweep*.25f,tip,.051f,.049f,.002f,Dark,Ivory,23,7,7);
        }
    }
}