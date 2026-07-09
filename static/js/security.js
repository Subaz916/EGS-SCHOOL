const Security = {
    init() {
        this.disableContext();
        this.disableShortcuts();
        this.detectDevTools();
        console.log("%cStop!", "color: red; font-size: 50px; font-weight: bold;");
    },
    disableContext() {
        document.addEventListener('contextmenu', e => {
            e.preventDefault();
            this.log('Right-click context menu accessed');
        });
    },
    disableShortcuts() {
        document.addEventListener('keydown', e => {
            if (e.key === 'F12' || (e.ctrlKey && e.shiftKey && ['I', 'i', 'J', 'j'].includes(e.key)) || (e.ctrlKey && ['U', 'u', 'S', 's', 'P', 'p'].includes(e.key))) {
                e.preventDefault();
                this.log(`Restricted shortcut pressed: ${e.key}`);
            }
        });
    },
    detectDevTools() {
        let devtoolsOpen = false;
        setInterval(() => {
            const widthDiff = window.outerWidth - window.innerWidth > 160;
            const heightDiff = window.outerHeight - window.innerHeight > 160;
            if (widthDiff || heightDiff) {
                if (!devtoolsOpen) {
                    devtoolsOpen = true;
                    this.log('Developer Tools opened');
                }
            } else { devtoolsOpen = false; }
        }, 1000);
    },
    async log(desc) {
        if(typeof Swal !== 'undefined') Swal.fire({icon:'warning', title:'Security Alert', text:'Action restricted for security.'});
        try {
            await fetch('/api/log_security', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({event_type: 'Suspicious Activity', description: desc})
            });
            if(window.MainApp) window.MainApp.loadSecurityLogs();
        } catch(e){}
    }
};
document.addEventListener('DOMContentLoaded', () => Security.init());
