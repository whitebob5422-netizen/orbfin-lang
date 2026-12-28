'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('notes',{
  read:()=>ipcRenderer.invoke('note'),
  save:text=>ipcRenderer.invoke('save',text),
  asset:name=>ipcRenderer.invoke('asset',name),
  saveImage:(bytes,type)=>ipcRenderer.invoke('save-image',bytes,type)
});
