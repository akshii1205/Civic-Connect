(function () {
    const API = 'php/api';
    const roles = {
        citizen: { title:'Citizen Login', subtitle:'Secure authentication portal', icon:'ti-user-plus', label:'Email address', placeholder:'you@example.com', endpoint:'login.php', to:'report.html', button:'Sign in' },
        officer: { title:'Officer Login', subtitle:'Secure officer authentication portal', icon:'ti-tool', label:'Official email address', placeholder:'name@municipality.gov', endpoint:'officer_login.php', to:'officer_dashboard.html', button:'Sign in to officer dashboard' },
        admin: { title:'Municipal Admin Login', subtitle:'Restricted municipal access', icon:'ti-shield-lock', label:'Official email address', placeholder:'name@municipality.gov', endpoint:'admin_login.php', to:'admin_dashboard.html', button:'Sign in to municipal dashboard' }
    };
    let role = 'citizen', redirect = '', code = '';
    const modal = document.createElement('div');
    modal.className = 'auth-modal-backdrop';
    modal.setAttribute('aria-hidden', 'true');
    document.body.appendChild(modal);

    function newCode() { code = String(Math.floor(1000 + Math.random() * 9000)); }
    function captcha() { return `<div class="shared-auth-captcha"><input id="sharedCaptcha" required inputmode="numeric" maxlength="4" autocomplete="off" placeholder="Enter CAPTCHA"><span class="shared-auth-code">${code}</span><button type="button" class="shared-auth-refresh" aria-label="Refresh CAPTCHA"><i class="ti ti-refresh"></i></button></div>`; }
    function shell(content, registration) {
        modal.innerHTML = `<section class="shared-auth-modal" role="dialog" aria-modal="true" aria-label="Authentication"><div class="shared-auth-head"><span class="shared-auth-icon"><i class="ti ${registration ? 'ti-user-plus' : roles[role].icon}"></i></span><div><h2>${registration ? 'Create a citizen account' : roles[role].title}</h2><p>${registration ? 'Register to report and track civic issues' : roles[role].subtitle}</p></div><button type="button" class="shared-auth-close" aria-label="Close sign in"><i class="ti ti-x"></i></button></div>${registration ? '' : `<div class="shared-auth-tabs"><button type="button" data-role="officer" class="${role==='officer'?'active':''}"><i class="ti ti-tool"></i>Officer Login</button><button type="button" data-role="citizen" class="${role==='citizen'?'active':''}"><i class="ti ti-user-plus"></i>Citizen Login</button><button type="button" data-role="admin" class="${role==='admin'?'active':''}"><i class="ti ti-shield-lock"></i>Admin Login</button></div>`}${content}</section>`;
        bind(registration);
    }
    function loginView() {
        newCode(); const d=roles[role];
        shell(`<form class="shared-auth-body" id="sharedLoginForm"><label for="sharedEmail">${d.label}</label><div class="input-icon-wrap"><i class="ti ti-mail"></i><input id="sharedEmail" type="email" required autocomplete="email" placeholder="${d.placeholder}"></div><label for="sharedPassword">Password</label><div class="input-icon-wrap"><i class="ti ti-lock"></i><input id="sharedPassword" type="password" required autocomplete="current-password" placeholder="Enter your password"></div>${role==='citizen'?'<p class="auth-forgot"><a href="forgot_password.html">Forgot password?</a></p>':''}${captcha()}<button class="shared-auth-submit" type="submit">${d.button}</button><div class="shared-auth-message"></div>${role==='citizen'?'<p class="shared-auth-switch">New here? <a href="#" data-register>Create an account</a></p>':''}</form>`, false);
    }
    function registerView() {
        newCode();
        shell(`<form class="shared-auth-body" id="sharedRegisterForm"><label for="regNameModal">Full name</label><div class="input-icon-wrap"><i class="ti ti-user"></i><input id="regNameModal" required placeholder="Your name"></div><label for="regEmailModal">Email address</label><div class="input-icon-wrap"><i class="ti ti-mail"></i><input id="regEmailModal" type="email" required placeholder="you@example.com"></div><label for="regPhoneModal">Phone number</label><div class="input-icon-wrap"><i class="ti ti-phone"></i><input id="regPhoneModal" placeholder="98765 43210"></div><label for="regPasswordModal">Password</label><div class="input-icon-wrap"><i class="ti ti-lock"></i><input id="regPasswordModal" type="password" required placeholder="Choose a password"></div>${captcha()}<button class="shared-auth-submit" type="submit">Create account</button><div class="shared-auth-message"></div><p class="shared-auth-switch">Already registered? <a href="#" data-login>Sign in</a></p></form>`, true);
    }
    function bind(registration) {
        const close = () => { modal.classList.remove('open'); modal.setAttribute('aria-hidden','true'); };
        modal.querySelector('.shared-auth-close').onclick = close;
        modal.onclick = e => { if (e.target === modal) close(); };
        modal.querySelectorAll('[data-role]').forEach(tab => tab.onclick=()=>{ role=tab.dataset.role; loginView(); });
        const refresh = () => { newCode(); modal.querySelector('.shared-auth-code').textContent=code; modal.querySelector('#sharedCaptcha').value=''; };
        modal.querySelector('.shared-auth-refresh').onclick = refresh;
        const message = modal.querySelector('.shared-auth-message');
        modal.querySelector('[data-register]')?.addEventListener('click', e => { e.preventDefault(); registerView(); });
        modal.querySelector('[data-login]')?.addEventListener('click', e => { e.preventDefault(); loginView(); });
        modal.querySelector('form').onsubmit = async event => {
            event.preventDefault();
            if (modal.querySelector('#sharedCaptcha').value.trim() !== code) { message.innerHTML='<p class="error-msg"><i class="ti ti-alert-circle"></i><span>CAPTCHA does not match.</span></p>'; refresh(); return; }
            const button=modal.querySelector('.shared-auth-submit'); button.disabled=true;
            try {
                let response, data;
                if (registration) {
                    button.textContent='Creating account...';
                    response=await fetch(`${API}/register.php`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:modal.querySelector('#regNameModal').value,email:modal.querySelector('#regEmailModal').value,phone:modal.querySelector('#regPhoneModal').value,password:modal.querySelector('#regPasswordModal').value})});
                    data=await response.json(); if(!response.ok) throw Error(data.error||'Account could not be created.');
                    message.innerHTML='<p class="success-msg"><i class="ti ti-circle-check"></i><span>Account created. You can now sign in.</span></p>'; setTimeout(loginView,900); return;
                }
                const d=roles[role]; button.textContent='Signing in...';
                response=await fetch(`${API}/${d.endpoint}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:modal.querySelector('#sharedEmail').value,password:modal.querySelector('#sharedPassword').value})});
                data=await response.json(); if(!response.ok) throw Error(data.error||'Sign in could not be completed.');
                if(role==='citizen'&&data.user&&data.user.role!=='citizen') throw Error('Please use the correct login tab for this account.');
                location.href=role==='citizen'?(redirect||d.to):d.to;
            } catch(error) { message.innerHTML=`<p class="error-msg"><i class="ti ti-alert-circle"></i><span>${error.message}</span></p>`; button.disabled=false; button.textContent=registration?'Create account':roles[role].button; }
        };
    }
    window.openAuthModal = (next='citizen', target='', notice='') => { role=roles[next]?next:'citizen'; redirect=target||''; loginView(); if(notice) modal.querySelector('.shared-auth-message').innerHTML=`<p class="info-msg"><i class="ti ti-info-circle"></i><span>${notice}</span></p>`; modal.classList.add('open'); modal.setAttribute('aria-hidden','false'); setTimeout(()=>modal.querySelector('input').focus(),20); };
    document.addEventListener('keydown', e => { if(e.key==='Escape') { modal.classList.remove('open'); modal.setAttribute('aria-hidden','true'); } });
    function showSigninNotice(){document.querySelector('.signin-required-toast')?.remove();const notice=document.createElement('div');notice.className='signin-required-toast';notice.innerHTML='<i class="ti ti-info-circle"></i> Please sign in first to continue.';document.body.appendChild(notice);setTimeout(()=>notice.remove(),3500);}
    document.addEventListener('click', async e => { const link=e.target.closest('a[href]'); if(!link)return; const href=link.getAttribute('href'); const match=href.match(/^(login|officer_login|admin_login)\.html/); if(match){ e.preventDefault(); window.openAuthModal(match[1]==='officer_login'?'officer':match[1]==='admin_login'?'admin':'citizen'); return; } if(!/^(report|reopen_complaint|my_complaints)\.html$/.test(href)) return; e.preventDefault(); try { const session=await fetch(`${API}/check_session.php`).then(r=>r.json()); if(session.loggedIn) location.href=href; else showSigninNotice(); } catch { showSigninNotice(); } });
    const params=new URLSearchParams(location.search); if(params.get('login')) window.openAuthModal(params.get('login'),params.get('redirect')||'');
})();
