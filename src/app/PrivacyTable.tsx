import { privacyRows } from './privacy';

export const PrivacyTable = () => (
  <table className="who">
    <thead><tr><th scope="col">Information</th><th scope="col">Who can read it</th><th scope="col">What is public</th></tr></thead>
    <tbody>{privacyRows.map(([what, who, open]) => <tr key={what}><th scope="row">{what}</th><td>{who}</td><td>{open}</td></tr>)}</tbody>
  </table>
);
