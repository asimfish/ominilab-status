/* The existing member gate appends an English form at runtime. Scope landmarks to this page. */
(()=>{
 const observe=new MutationObserver(()=>{
   const locked=document.querySelector('.ol-login');
   if(locked){
     locked.setAttribute('role','main');
     locked.setAttribute('aria-label','Member sign-in');
     locked.lang='en';
     const brand=locked.querySelector('.ol-login-brand');
     if(brand){brand.setAttribute('role','heading');brand.setAttribute('aria-level','1')}
   }
   const signout=document.getElementById('signOut');
   if(signout){signout.textContent='退出';signout.setAttribute('aria-label','退出登录')}
   if(signout||document.querySelector('#app>.heading'))observe.disconnect();
 });
 observe.observe(document.body,{childList:true,subtree:true});
 document.querySelector('.skip').addEventListener('click',e=>{
   e.preventDefault();document.getElementById('content').focus();
 });
})();
