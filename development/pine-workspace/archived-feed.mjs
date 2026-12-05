// Internal server-side history adapter. Never expose a public raw-feed endpoint.
export function createArchivedFeed({archive,feed}){
 return {...feed,async candles(symbol,tf,count=500,signal){
  if(signal?.aborted)throw Error('History cancelled');
  // Use the trusted provider archive only when enabled for this instrument.
  await archive.synchronize(symbol,tf);
  if(signal?.aborted)throw Error('History cancelled');
  const rows=archive.load(symbol,tf,count);
  if(!rows.length)throw Error('History unavailable');
  return rows;
 }};
}
