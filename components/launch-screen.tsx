// The launch screen: "Nancy" and today's date on a dark ground, shown once
// when the app opens, then faded into whatever page loaded underneath.
//
// Timing (30 fps frames), modelled on The Atlantic's Android launch:
//   0–0.3 s   ground only
//   0.3–0.7 s mark and date fade in (12 frames)
//   0.7–2.8 s hold
//   2.8–2.9 s fade out (3 frames)
// It is pure CSS, rendered on the server, so it is on screen from the first
// paint. The inline script runs before paint: it skips the screen if it has
// already played in this browser session (a reload or a sign-in redirect),
// and writes the date in the reader's language and time zone. The date goes
// in an attribute shown by CSS, so React's hydration doesn't wipe it.
// Spec: Nancy project doc claude/nancy-launch-screen.md.

const SCRIPT = `(function(){try{
var el=document.getElementById("launch-screen");if(!el)return;
if(sessionStorage.getItem("nancy-launched")){el.setAttribute("data-skip","");return;}
sessionStorage.setItem("nancy-launched","1");
var d=document.getElementById("launch-date");
if(d)d.setAttribute("data-date",new Intl.DateTimeFormat(document.documentElement.lang||undefined,{year:"numeric",month:"long",day:"numeric"}).format(new Date()));
}catch(e){}})();`;

export function LaunchScreen() {
  return (
    <>
      <div id="launch-screen" className="launch-screen" aria-hidden="true" suppressHydrationWarning>
        <div className="launch-mark">
          <div className="launch-name">Nancy</div>
          <div id="launch-date" className="launch-date" suppressHydrationWarning />
        </div>
      </div>
      <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />
    </>
  );
}
