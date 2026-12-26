// Keep the expression intact: break only before top-level relation/additive operators.
export function latexBreaks(value){
 const s=String(value);let brace=0,paren=0,square=0,delim=0;const cuts=[];
 for(let i=0;i<s.length;i++){
  const c=s[i];if(c==='\\'){
   const m=s.slice(i).match(/^\\([A-Za-z]+|.)/);if(!m)continue;
   const cmd=m[1];
   if(cmd==='left')delim++;else if(cmd==='right')delim=Math.max(0,delim-1);
   if(!brace&&!paren&&!square&&!delim&&i>0&&['quad','qquad','le','ge','leq','geq','approx','equiv'].includes(cmd))cuts.push(i);
   i+=m[0].length-1;continue;
  }
  if(c==='{')brace++;else if(c==='}')brace=Math.max(0,brace-1);
  else if(c==='(')paren++;else if(c===')')paren=Math.max(0,paren-1);
  else if(c==='[')square++;else if(c===']')square=Math.max(0,square-1);
  else if(!brace&&!paren&&!square&&!delim&&i>0&&'=+-<>'.includes(c)&&!/[=+\-<>,_^]/.test(s[i-1]))cuts.push(i);
 }
 return cuts;
}
