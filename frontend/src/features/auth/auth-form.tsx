'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { Button, ButtonLink } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { setDemoMode } from '@/features/workspace/demo-mode'

const authModes = {
  signin: {
    eyebrow: 'WELCOME BACK',
    heading: 'Sign in to LifeOS',
    description: 'Continue to your personal intelligence workspace.',
    action: 'Sign in',
    destination: '/dashboard',
  },
  create: {
    eyebrow: 'CREATE YOUR WORKSPACE',
    heading: 'Begin understanding your life',
    description: 'No credit card. Your data stays yours.',
    action: 'Create account',
    destination: '/onboarding',
  },
  reset: {
    eyebrow: 'ACCOUNT RECOVERY',
    heading: 'Reset your password',
    description: 'We’ll send a secure reset link to your email.',
    action: 'Send reset link',
    destination: '/dashboard',
  },
} as const

export function AuthForm() {
  const router = useRouter()
  const [mode, setMode] = useState<keyof typeof authModes>('signin')
  const [demoError, setDemoError] = useState(false)
  const { eyebrow, heading, description, action, destination } = authModes[mode]

  function openDemo() {
    const saved = setDemoMode(true)
    setDemoError(!saved)
    if (saved) router.push('/dashboard')
  }

  return (
    <div className="auth-form">
      <span className="kicker">{eyebrow}</span>
      <h1>{heading}</h1>
      <p>{description}</p>
      <label className="form-field">Email address<input type="email" placeholder="you@example.com" /></label>
      {mode !== 'reset' && (
        <label className="form-field">Password<input type="password" placeholder="Enter your password" /></label>
      )}
      {mode === 'signin' && (
        <button type="button" className="forgot" onClick={() => setMode('reset')}>Forgot password?</button>
      )}
      <ButtonLink href={destination} primary className="full" onNavigate={() => setDemoMode(false)}>
        {action} <Icon name="arrow" />
      </ButtonLink>
      {mode === 'signin' && (
        <>
          <Button className="full" onClick={openDemo}>Load demo data</Button>
          {demoError && <p className="negative" role="alert">Demo mode requires browser session storage.</p>}
        </>
      )}
      <div className="auth-switch">
        {mode === 'signin' && (
          <>New to LifeOS? <button type="button" onClick={() => setMode('create')}>Create an account</button></>
        )}
        {mode === 'create' && (
          <>Already have an account? <button type="button" onClick={() => setMode('signin')}>Sign in</button></>
        )}
        {mode === 'reset' && (
          <button type="button" onClick={() => setMode('signin')}>Back to sign in</button>
        )}
      </div>
      <small className="prototype-note">Prototype authentication only. No account service is connected.</small>
    </div>
  )
}
