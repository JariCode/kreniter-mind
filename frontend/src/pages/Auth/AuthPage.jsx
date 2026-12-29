import { SignIn, SignUp } from '@clerk/react'
import ClerkLoading from '../../components/ClerkLoading/ClerkLoading'
import '../LandingPage/LandingPage.css'
import './AuthPage.css'

// Signing in or up on a page of its own, on the landing page's background.
// People arrive here from an invitation link and when Clerk continues a
// sign-in that started elsewhere, e.g. with Google. The button on the landing
// page opens the same form as a dialog. Clerk's step is in the hash of the
// address.
function AuthPage({ page, clerkLoaded }) {
  const Form = page === 'sign-in' ? SignIn : SignUp

  return (
    <main id={`${page}-page`} className="landing-page">
      <div className="auth-content">
        {clerkLoaded ? (
          <Form routing="hash" fallback={<ClerkLoading />} />
        ) : (
          <ClerkLoading />
        )}
      </div>
    </main>
  )
}

export default AuthPage
