const { contextBridge, ipcRenderer } = require('electron');

const EVENTS = ['data:changed', 'close:ask', 'nav', 'popout:state'];

contextBridge.exposeInMainWorld('api', {
  boot: () => ipcRenderer.invoke('boot:get'),
  completeSetup: (payload) => ipcRenderer.invoke('boot:complete', payload),
  acceptTerms: () => ipcRenderer.invoke('boot:acceptTerms'),
  save: (data) => ipcRenderer.invoke('data:save', data),
  saveSync: (data) => ipcRenderer.sendSync('data:saveSync', data),
  chooseFolder: () => ipcRenderer.invoke('dialog:folder'),
  moveData: (dir) => ipcRenderer.invoke('data:move', dir),
  openDataFolder: () => ipcRenderer.invoke('data:openFolder'),
  exportBackup: (data) => ipcRenderer.invoke('backup:export', data),
  importBackup: () => ipcRenderer.invoke('backup:import'),
  pickFiles: (opts) => ipcRenderer.invoke('file:pick', opts),
  open: (target) => ipcRenderer.invoke('shell:open', target),
  notify: (n) => ipcRenderer.invoke('notify', n),
  copyText: (text) => ipcRenderer.invoke('clipboard:write', text),
  savePng: (payload) => ipcRenderer.invoke('png:save', payload),
  saveText: (payload) => ipcRenderer.invoke('file:saveText', payload),
  closeChoice: (choice) => ipcRenderer.send('close:choice', choice),
  popout: (view, id) => ipcRenderer.invoke('popout:open', { view, id }),
  setPinned: (pinned) => ipcRenderer.invoke('popout:pin', pinned),
  popoutClose: () => ipcRenderer.invoke('popout:close'),
  focusMain: (page) => ipcRenderer.invoke('window:focusMain', page),
  setTitleBar: (o) => ipcRenderer.invoke('window:titleBar', o),
  on: (channel, cb) => {
    if (!EVENTS.includes(channel)) return;
    ipcRenderer.on(channel, (_e, payload) => cb(payload));
  },
});
