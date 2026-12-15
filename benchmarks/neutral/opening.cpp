// Independent row-major frontier count adapted from the earlier offline normalizer.
// Each state carries prefix count and 15 first moments, one per D4 orbit.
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
using Counts=array<U,16>;
struct Start { int length; U cells,halo; vector<int> marks; };
struct Boat { __uint128_t cells,halo; };
int main() {
  array<vector<Boat>,5> boats;
  constexpr U low=(1ULL<<48)-1;
  unordered_map<U,Counts> a,b;
  a[(1ULL<<48)*(4+8*3+64*2+512)][0]=1;
  for(int i=0;i<100;i++) {
    vector<Start> starts;
    for(int n=1;n<=4;n++) for(int step:{1,10}) {
      if((n==1&&step==10)||(step==1?i%10:i/10)+n>10) continue;
      Start s{n,0,0,{}};
      Boat ship{};
      for(int j=0;j<n;j++) {
        int c=i+j*step,r=c/10,k=c%10;
        if(r<=k&&k<5) s.marks.push_back(1+k*(k+1)/2+r);
        s.cells|=1ULL<<(c-i);
        ship.cells|=__uint128_t(1)<<c;
        for(int x=max(0,r-1);x<=min(9,r+1);x++)for(int y=max(0,k-1);y<=min(9,k+1);y++) {
          int q=x*10+y;
          if(q>=i) s.halo|=1ULL<<(q-i);
          ship.halo|=__uint128_t(1)<<q;
        }
      }
      starts.push_back(s);
      boats[n].push_back(ship);
    }
    b.clear();
    for(const auto& [key,v]:a) {
      U fields=key&~low, blocked=key&low;
      auto update=[&](U next,const vector<int>& marks) {
        auto& w=b[next];
        assert(UINT64_MAX-w[0]>=v[0]);
        for(int j=0;j<16;j++) w[j]+=v[j];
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
  // Independent streams, whole-tuple rejection. Pool count within board before
  // estimating between-board variance. No candidate PRNG or sequential weights.
  array<double,16> total{},squared{};
  long long tries=0;
  for(int stream=0;stream<32;stream++) {
    mt19937_64 gen(9304187+stream*104729);
    for(int count=0;count<2000;) {
      tries++;
      __uint128_t occupied=0,forbidden=0;
      bool valid=true;
      for(int n:{4,3,3,2,2,2,1,1,1,1}) {
        const auto& ship=boats[n][uniform_int_distribution<int>(0,boats[n].size()-1)(gen)];
        if(forbidden&ship.cells) {valid=false; break;}
        forbidden|=ship.halo;
        occupied|=ship.cells;
      }
      if(!valid) continue;
      count++;
      Counts row{};
      for(int c=0;c<100;c++) if(occupied&(__uint128_t(1)<<c)) {
        int x=min(c/10,9-c/10),y=min(c%10,9-c%10);
        if(x>y) swap(x,y);
        row[1+y*(y+1)/2+x]++;
      }
      for(int j=1;j<=15;j++) {total[j]+=row[j];squared[j]+=row[j]*row[j];}
    }
  }
  cout.precision(15);
  cout<<"{\"fleets\":"<<exact[0]<<",\"accepted\":64000,\"attempts\":"<<tries<<",\"orbits\":[";
  U sum=0;
  for(int k=0;k<5;k++) for(int r=0;r<=k;r++) {
    int j=1+k*(k+1)/2+r,m=r==k?4:8;
    double avg=total[j]/64000, se=sqrt((squared[j]/64000-avg*avg)/63999)/m;
    sum+=m*exact[j];
    if(j>1) cout<<",";
    cout<<"\n{\"cell\":"<<r*10+k<<",\"size\":"<<m<<",\"count\":"<<exact[j]
      <<",\"exact\":"<<double(exact[j])/exact[0]<<",\"rejection\":"<<avg/m<<",\"se\":"<<se<<"}";
  }
  assert(sum==20*exact[0]);
  cout<<"\n]}\n";
}
