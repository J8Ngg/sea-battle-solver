// Conditional hunt marginals via the opening frontier recurrence. Input lines
// give remaining length counts (1..4) followed by a 100-bit availability string.
#include <array>
#include <algorithm>
#include <cstdint>
#include <vector>
#include <iostream>
#include <unordered_map>
#include <random>
#include <cassert>
using namespace std;
using U=uint64_t;
using Counts=array<U,101>;
struct Start { int length; U cells,halo; vector<int> marks; };
int main(){
  int n1,n2,n3,n4;
  string free;
  while(cin>>n1>>n2>>n3>>n4>>free){
  assert(free.size()==100);
  constexpr U low=(1ULL<<48)-1;
  unordered_map<U,Counts> a,b;
  a[(1ULL<<48)*(n1+8*n2+64*n3+512*n4)][0]=1;
  for(int i=0;i<100;i++) {
    vector<Start> starts;
    for(int n=1;n<=4;n++) for(int step:{1,10}) {
      if((n==1&&step==10)||(step==1?i%10:i/10)+n>10) continue;
      Start s{n,0,0,{}};
      bool legal=true;
      for(int j=0;j<n;j++) {
        int c=i+j*step,r=c/10,k=c%10;
        s.marks.push_back(c+1);
        if(free[c]!='1')legal=false;
        s.cells|=1ULL<<(c-i);
        for(int x=max(0,r-1);x<=min(9,r+1);x++)for(int y=max(0,k-1);y<=min(9,k+1);y++) {
          int q=x*10+y;
          if(q>=i) s.halo|=1ULL<<(q-i);
        }
      }
      if(legal)starts.push_back(s);
    }
    b.clear();
    for(const auto& [key,v]:a) {
      U fields=key&~low, blocked=key&low;
      auto update=[&](U next,const vector<int>& marks) {
        auto& w=b[next];
        assert(UINT64_MAX-w[0]>=v[0]);
        for(int j=0;j<101;j++) w[j]+=v[j];
        for(int j:marks) w[j]+=v[0];
      };
      update(fields|(blocked>>1),{});
      if(blocked&1) continue;
      for(auto& s:starts) {
        U unit=1ULL<<(48+3*(s.length-1));
        if((fields&(unit*7))&&!(blocked&s.cells)) update((fields-unit)|((blocked|s.halo)>>1),s.marks);
      }
    }
    a.swap(b);
  }
  const Counts& exact=a.at(0);
  U sum=0;
  for(int i=1;i<=100;i++)sum+=exact[i];
  assert(sum==exact[0]*(n1+2*n2+3*n3+4*n4));
  for(auto x:exact)cout<<x<<" ";
  cout<<endl;
  }
}
