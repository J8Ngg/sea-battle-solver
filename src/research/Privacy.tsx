import { contact, mode, operator, researchAPI } from './contribution';

function Overview() {
  return (
    <>
      <p>
        Sharing is optional for players aged 16 or older. You can play without sharing.{' '}
        {operator || 'The test operator'} uses your selection with your consent to study ship placements and
        shots. Individual records stay private. A distinctive game may be recognizable.
      </p>
      <p>
        Save your private receipt even if the request times out. Use Research receipts to withdraw. Withdrawal
        removes the matching live game. We may be unable to find it without the receipt.
      </p>
    </>
  );
}
function PrivacyDetails() {
  return (
    <>
      {contact && (
        <p>
          Either player can contact {contact} with questions or requests. Keep receipt codes and private
          messages out of email.
        </p>
      )}
      <p>
        A player can share the ships they found, their shots and solver settings, their own fleet and
        optionally their opponent’s shot count. We include the result, source, versions, test flag, 16+
        declaration and consent. No player names, messages or birth dates are requested.
      </p>
      <p>
        We record the UTC submission day, quality checks and a random receipt ID. We check the private code
        without storing it. We use fingerprints of game data to detect repeats. This can link similar
        submissions.
      </p>
      <p>
        {mode === 'local'
          ? 'This test uses a local database.'
          : 'GitHub Pages logs IP addresses on visits. Cloudflare stores games in the US and may process requests elsewhere, including IP and browser details. Provider logs follow their own policies.'}
      </p>
      <p>
        Games expire after {mode === 'staging' ? 'two UTC days, or one' : '30 UTC days, or seven'} if flagged
        for review. Rejection counts and withdrawn receipt IDs expire after seven UTC days. Cleanup can lag.
        Cloudflare recovery copies can last seven more days.
      </p>
      <p>
        The operator deletes private analysis copies within 24 hours or by expiry, whichever comes first. Only
        combined statistics that cannot reasonably identify a game may be kept or published long term.
        Withdrawal cannot undo those statistics.
      </p>
    </>
  );
}
export function ResearchPrivacy({ standalone = false }: { standalone?: boolean }) {
  if (standalone) {
    if (!contact || !researchAPI()) return null;
    return (
      <details className="advanced" id="research-privacy">
        <summary>Research privacy and contact</summary>
        {mode === 'withdraw' && <p>New submissions are paused.</p>}
        <Overview />
        <PrivacyDetails />
      </details>
    );
  }
  return (
    <>
      <Overview />
      <details>
        <summary>Retention, withdrawal and privacy</summary>
        <PrivacyDetails />
      </details>
    </>
  );
}
