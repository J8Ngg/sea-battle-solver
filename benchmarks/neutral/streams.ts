// xoshiro128** with separate domain/evidence/replicate tags. No sampled board state.
export function stream(tag:string) {
  function hash(i:number) {
    let x=2166136261 ^ i;
    for(let j=0;j<tag.length;j++) x=Math.imul(x^tag.charCodeAt(j),16777619);
    x=Math.imul(x^(x>>>16),0x7feb352d);
    x=Math.imul(x^(x>>>15),0x846ca68b);
    return x^(x>>>16);
  }
  let a=hash(0),b=hash(1),c=hash(2),d=hash(3);
  if(!(a|b|c|d)) throw Error('zero initial state');
  return ()=>{
    const x=Math.imul(b,5),t=b<<9;
    const result=Math.imul((x<<7)|(x>>>25),9);
    c^=a; d^=b; b^=c; a^=d; c^=t; d=(d<<11)|(d>>>21);
    return result>>>0;
  };
}
