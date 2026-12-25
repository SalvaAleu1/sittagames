"use client";
export default ({ reset }: { reset: () => void }) => <div className="panel narrow"><h1>This screen stopped working</h1><p>Your match and points are safe on the server.</p><button className="btn red" onClick={reset}>Open it again</button></div>;
