import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { AuthShell } from './Login.jsx';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [step, setStep] = useState('request');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const request = async (e) => {
    e.preventDefault();
    setLoading(true); setError(''); setMessage('');
    try {
      const res = await api.forgotPassword({ email });
      setMessage(res.reset_token
        ? 'Token generated (development mode). Copy it into the field below.'
        : res.message);
      if (res.reset_token) setToken(res.reset_token);
      setStep('reset');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const reset = async (e) => {
    e.preventDefault();
    setLoading(true); setError('');
    try {
      await api.resetPassword({ reset_token: token, password });
      setMessage('Password reset. You can now sign in.');
      setStep('done');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Reset password" subtitle="We'll issue a reset token you can use to set a new password.">
      {step === 'request' && (
        <form onSubmit={request} className="space-y-4">
          {error && <div className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>}
          <div>
            <label className="label">Email</label>
            <input type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <button className="btn-primary w-full" disabled={loading}>Request reset token</button>
          <div className="text-center text-sm"><Link to="/login" className="text-brand-600 hover:underline">Back to sign in</Link></div>
        </form>
      )}
      {step === 'reset' && (
        <form onSubmit={reset} className="space-y-4">
          {message && <div className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{message}</div>}
          {error && <div className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>}
          <div>
            <label className="label">Reset token</label>
            <input required className="input" value={token} onChange={(e) => setToken(e.target.value)} />
          </div>
          <div>
            <label className="label">New password</label>
            <input type="password" required minLength={8} className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <button className="btn-primary w-full" disabled={loading}>Set new password</button>
        </form>
      )}
      {step === 'done' && (
        <div className="space-y-4">
          <div className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{message}</div>
          <Link to="/login" className="btn-primary w-full">Back to sign in</Link>
        </div>
      )}
    </AuthShell>
  );
}
