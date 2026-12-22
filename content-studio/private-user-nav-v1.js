/* Content Studio is hidden from every user sidebar until explicitly re-enabled.
   Studio routes, data, and server-side authorization remain unchanged. */
(function(){
'use strict';
document.getElementById('pspPrivateContentStudioNav')?.remove();
})();
