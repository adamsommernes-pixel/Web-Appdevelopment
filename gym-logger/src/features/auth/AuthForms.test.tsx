// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '../../test/render';
import { AuthError, EmailTakenError, NotConfirmedError } from '../../auth/types';
import { Login, SignUp } from './AuthForms';

const auth = vi.hoisted(() => ({
  signUp: vi.fn(),
  signIn: vi.fn(),
  backend: { kind: 'cloud' as const, resendConfirmation: vi.fn(), resetPassword: vi.fn() },
}));
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => auth, emailLink: { outcome: null, consumed: false } }));

function LoginState() {
  const s = useLocation().state as { email?: string; forgot?: boolean } | null;
  return <div data-testid="login-state">{JSON.stringify(s)}</div>;
}

function show(path: '/signup' | '/login', login = <Login />) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/signup" element={<SignUp />} />
        <Route
          path="/login"
          element={
            <>
              {login}
              <LoginState />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

async function fillSignUp(email = 'ola@example.com') {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Navn'), 'Ola');
  await user.type(screen.getByLabelText('E-post'), email);
  await user.type(screen.getByLabelText('Passord (minst 8 tegn)'), 'sterkt-passord');
  await user.click(screen.getByLabelText('Jeg er 13 år eller eldre'));
  await user.click(screen.getByRole('button', { name: 'Lag konto' }));
  return user;
}

describe('Lag konto', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('krever at du bekrefter at du er 13 år eller eldre', async () => {
    show('/signup');
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Navn'), 'Ola');
    await user.type(screen.getByLabelText('E-post'), 'ola@example.com');
    await user.type(screen.getByLabelText('Passord (minst 8 tegn)'), 'sterkt-passord');
    await user.click(screen.getByRole('button', { name: 'Lag konto' }));
    expect((await screen.findByRole('alert')).textContent).toContain('13 år eller eldre');
    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it('sender navn, e-post og passord, og viser hvor bekreftelsen ble sendt', async () => {
    auth.signUp.mockResolvedValue('confirm-email');
    show('/signup');
    const user = await fillSignUp('ola@example.com');
    expect(auth.signUp).toHaveBeenCalledWith('Ola', 'ola@example.com', 'sterkt-passord');
    expect(await screen.findByText('Sjekk e-posten')).toBeTruthy();
    expect(document.querySelector('[data-sent-to]')?.textContent).toContain('ola@example.com');

    // «Feil e-post?»: tilbake med alt utfylt
    await user.click(screen.getByRole('button', { name: 'Feil e-post?' }));
    expect((screen.getByLabelText('E-post') as HTMLInputElement).value).toBe('ola@example.com');
    expect((screen.getByLabelText('Navn') as HTMLInputElement).value).toBe('Ola');
  });

  it('e-post i bruk: sier det og sender videre til innlogging med e-posten', async () => {
    auth.signUp.mockRejectedValue(new EmailTakenError('Det finnes allerede en konto med denne e-posten.'));
    show('/signup');
    const user = await fillSignUp();
    expect((await screen.findByRole('alert')).textContent).toContain('Det finnes allerede en konto');
    await user.click(screen.getByRole('button', { name: 'Glemt passord?' }));
    await waitFor(() =>
      expect(screen.getByTestId('login-state').textContent).toBe(JSON.stringify({ email: 'ola@example.com', forgot: true })),
    );
  });

  it('viser feilmeldingen fra kontosystemet, og en generell melding ved andre feil', async () => {
    auth.signUp.mockRejectedValueOnce(new AuthError('Passordet er for kort.'));
    show('/signup');
    const user = await fillSignUp();
    expect((await screen.findByRole('alert')).textContent).toBe('Passordet er for kort.');
    auth.signUp.mockRejectedValueOnce(new Error('nettverk'));
    await user.click(screen.getByRole('button', { name: 'Lag konto' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Noe gikk galt. Prøv igjen.'));
  });
});

describe('Logg inn', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('logger inn med e-post og passord', async () => {
    auth.signIn.mockResolvedValue(undefined);
    show('/login');
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('E-post'), 'ola@example.com');
    await user.type(screen.getByLabelText('Passord'), 'sterkt-passord');
    await user.click(screen.getByRole('button', { name: 'Logg inn' }));
    expect(auth.signIn).toHaveBeenCalledWith('ola@example.com', 'sterkt-passord');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('ikke bekreftet: tilbyr ny bekreftelse til samme e-post', async () => {
    auth.signIn.mockRejectedValue(new NotConfirmedError('E-posten er ikke bekreftet.'));
    auth.backend.resendConfirmation.mockResolvedValue(undefined);
    show('/login');
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('E-post'), 'ola@example.com');
    await user.type(screen.getByLabelText('Passord'), 'feil-passord');
    await user.click(screen.getByRole('button', { name: 'Logg inn' }));
    await user.click(await screen.findByRole('button', { name: 'Send ny bekreftelse' }));
    expect(auth.backend.resendConfirmation).toHaveBeenCalledWith('ola@example.com');
  });
});
