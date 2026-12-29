try{var d=document.documentElement,t=localStorage.getItem('theme')||(matchMedia('(prefers-color-scheme: light)').matches?'light':'dark');d.dataset.theme=t;
if(location.pathname==='/'&&!sessionStorage.getItem('unfold')&&!matchMedia('(prefers-reduced-motion: reduce)').matches){d.classList.add('do-unfold');sessionStorage.setItem('unfold','1')}}catch(e){}
document.addEventListener('visibilitychange',function(){document.body&&document.body.classList.toggle('is-hidden',document.hidden)});
