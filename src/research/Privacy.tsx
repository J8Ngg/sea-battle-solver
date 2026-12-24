import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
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
      <h3>What you share</h3>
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
      <h3>Storage and retention</h3>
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

export const privacyHash = '#research-privacy';

function PrivacyLink() {
  return (
    <a href={privacyHash} aria-haspopup="dialog" className="privacy-link">
      Privacy &amp; Research
    </a>
  );
}

export function ResearchPrivacy() {
  return (
    <>
      <Overview />
      <PrivacyLink />
    </>
  );
}

function Notice({ dismiss, fromLink }: { dismiss: () => void; fromLink: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    // On touch devices the opener may never receive browser focus.
    const opener =
      fromLink &&
      document.querySelector<HTMLAnchorElement>('dialog[open] .privacy-link, footer .privacy-link');
    el.showModal();
    el.querySelector('h2')?.focus({ preventScroll: true });
    return () => {
      el.close();
      if (opener) opener.focus({ preventScroll: true });
    };
  }, [fromLink]);

  function cycleFocus(e: KeyboardEvent) {
    if (e.key !== 'Tab') return;
    e.preventDefault();
    const toBody = e.target === close.current || (e.target !== body.current && e.shiftKey);
    (toBody ? body : close).current?.focus();
  }

  return (
    <dialog
      ref={dialog}
      className="privacy-modal"
      id="research-privacy"
      aria-labelledby="privacy-title"
      aria-modal="true"
      onKeyDown={cycleFocus}
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
    >
      <div className="section-heading">
        <h2 id="privacy-title" tabIndex={-1}>
          Privacy &amp; Research
        </h2>
        <button ref={close} onClick={dismiss} aria-label="Close">
          <span>Close</span>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20">
            <path d="M4 4l12 12M16 4L4 16" fill="none" stroke="currentColor" strokeWidth="1.8" />
          </svg>
        </button>
      </div>
      <div
        ref={body}
        className="privacy-body"
        role="region"
        aria-label="Research privacy and contact"
        tabIndex={0}
      >
        {mode === 'withdraw' && <p>New submissions are paused.</p>}
        <Overview />
        <PrivacyDetails />
      </div>
    </dialog>
  );
}

export function PrivacyModal() {
  const [source, setSource] = useState<'direct' | 'link' | null>(() =>
    location.hash === privacyHash ? 'direct' : null,
  );
  useEffect(() => {
    function followLink() {
      setSource(location.hash === privacyHash ? 'link' : null);
    }
    window.addEventListener('hashchange', followLink);
    return () => window.removeEventListener('hashchange', followLink);
  }, []);

  function dismiss() {
    if (source === 'link') {
      history.back();
    } else {
      // A direct link may be the first page in a standalone app.
      history.replaceState(history.state, '', location.pathname + location.search);
      setSource(null);
    }
  }

  if (!researchAPI()) return null;
  const slot = document.getElementById('privacy-link');
  return (
    <>
      {contact && slot && createPortal(<PrivacyLink />, slot)}
      {source && <Notice dismiss={dismiss} fromLink={source === 'link'} />}
    </>
  );
}
