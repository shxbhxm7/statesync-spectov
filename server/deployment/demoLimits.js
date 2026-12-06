// Global per-process limits deliberately avoid trusting spoofable forwarded IPs.
export function createDemoLimiter({now=Date.now}={}) {
 const rules={demo:[20,3600000],private:[20,60000],join:[30,60000],pair:[30,60000]};
 const buckets=new Map();
 return function allow(action) {
   const rule=rules[action]; if(!rule)return true;
   const [limit,window]=rule, time=now();
   let bucket=buckets.get(action);
   if(!bucket || time>=bucket.until){bucket={count:0,until:time+window};buckets.set(action,bucket);}
   if(bucket.count>=limit)return false;
   bucket.count++;return true;
 };
}
