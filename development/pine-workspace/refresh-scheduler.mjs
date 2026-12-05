// One bounded pending refresh, one active refresh. Never accumulate tick backlog.
export function createRefreshScheduler({run,onError=()=>{},delayMs=750,setTimer=setTimeout,clearTimer=clearTimeout}){
 let closed=false,pending=false,active=false,timer=null;
 function arm(){if(closed||active||!pending||timer!==null)return;timer=setTimer(()=>{timer=null;void drain();},delayMs);}
 async function drain(){if(closed||active||!pending)return;pending=false;active=true;try{await run();}catch(e){if(!closed)onError(e);}finally{active=false;arm();}}
 function request(){if(closed)return;pending=true;arm();}
 function clear(){pending=false;if(timer!==null){clearTimer(timer);timer=null;}}
 function dispose(){closed=true;clear();}
 return {request,clear,dispose};
}
