// The note in this page and the text document of VS Code. Both sides may change
// at any time. Edits made here wait until VS Code has taken the one before, and
// move along when a change from elsewhere arrives first.
import {Annotation,ChangeSet,Transaction} from '@codemirror/state';

export const remote=Annotation.define();
export class Sync {
  constructor(version,length,send){Object.assign(this,{version,length,send,sent:null,rest:null,waiting:[]})}
  /** Resolves when VS Code has everything that was typed. */
  settled(){return new Promise(done=>{this.waiting.push(done);this.flush()})}
  /** An update of the view. Keeps what was typed here. */
  take(update) {
    for(const t of update.transactions)if(t.docChanged&&!t.annotation(remote))this.rest=this.rest?this.rest.compose(t.changes):t.changes;
    this.flush();
  }
  flush() {
    if(!this.sent&&!this.rest){for(const f of this.waiting.splice(0))f();return}
    if(this.sent)return;
    this.sent=this.rest;this.rest=null;
    const changes=[];
    this.sent.iterChanges((from,to,a,b,text)=>changes.push({from,to,insert:text.toString()}));
    this.send({type:'edit',base:this.version,changes});
  }
  accepted(version) {
    this.version=version;this.length=this.sent.newLength;this.sent=null;this.flush();
  }
  /** A change from the text editor, Git or another program. */
  receive(view,{version,changes}) {
    const local=this.sent&&this.rest?this.sent.compose(this.rest):this.sent??this.rest,theirs=ChangeSet.of(changes,this.length);
    this.version=version;this.length=theirs.newLength;this.sent=null;
    this.rest=local&&local.map(theirs,true);
    view.dispatch({changes:local?theirs.map(local):theirs,annotations:[remote.of(true),Transaction.addToHistory.of(false)]});
    this.flush();
  }
  /** VS Code refused the edit. Its text wins. */
  refused(view,{version,text}) {
    this.version=version;this.length=text.length;this.sent=this.rest=null;
    view.dispatch({changes:{from:0,to:view.state.doc.length,insert:text},annotations:[remote.of(true),Transaction.addToHistory.of(false)]});
    this.flush();
  }
}
