import LegalContact from './LegalContact'
import LegalLink from './LegalLink'

function TermsOfService({ onOpenPage }) {
  return (
    <>
      <p>
        By creating an account or using Kreniter Mind, you agree to these
        Terms of Service. If you do not agree, please do not use the
        application.
      </p>

      <h3>1. About Kreniter Mind</h3>
      <p>
        Kreniter Mind is a workspace for projects, tasks, notes, files, time
        tracking and a calendar. It includes an AI Assistant that helps you
        work with your own data and Coding AI, a read-only helper for public
        GitHub repositories. Kreniter Mind is a personal project developed by
        JariCode (jaricode.fi). It is free and provided &quot;as is&quot; and
        &quot;as available&quot;. These Terms also apply to the Kreniter Mind
        desktop application when it is released.
      </p>

      <h3>2. Access and accounts</h3>
      <ul>
        <li>
          Kreniter Mind is invite-only. You can only create an account with
          an invitation from the developer.
        </li>
        <li>You must be at least 18 years old to use Kreniter Mind.</li>
        <li>
          Sign-in is handled by Clerk, with an email address and password or,
          where offered, with Google.
        </li>
        <li>
          You are responsible for keeping your sign-in details safe and for
          all activity under your account.
        </li>
      </ul>

      <h3>3. Your content</h3>
      <ul>
        <li>
          You keep ownership of everything you add to Kreniter Mind, such as
          projects, tasks, notes and files.
        </li>
        <li>
          You are responsible for your content and must have the right to
          upload and use it.
        </li>
        <li>
          You must not upload unlawful content, content that infringes the
          rights of others, or malware.
        </li>
        <li>
          A single file in Files can be at most 100 MB. Attachments to the AI
          Assistant and Coding AI have lower limits.
        </li>
      </ul>

      <h3>4. Acceptable use</h3>
      <p>
        You agree to use Kreniter Mind only for its intended purpose and in a
        lawful way. You must not:
      </p>
      <ul>
        <li>try to gain access to other users&apos; data or accounts</li>
        <li>
          try to disrupt, overload or attack the application or its servers,
          or get around its usage limits
        </li>
        <li>
          misuse the AI Assistant or Coding AI, for example to produce
          harmful or unlawful content
        </li>
      </ul>
      <p>
        Breaking these rules may lead to your account being suspended or
        deleted.
      </p>

      <h3>5. The AI Assistant</h3>
      <p>
        The AI Assistant generates its replies, speech and images with AI
        (OpenAI). Its replies may be inaccurate, and they are not
        professional advice of any kind. Changes to your data, such as
        creating or deleting tasks, are only made after you confirm them. Do
        not share passwords, API keys or sensitive personal information with
        the assistant.
      </p>

      <h3>6. Coding AI</h3>
      <p>
        Coding AI reads public GitHub repositories that you choose and
        answers questions about them. It never changes a repository. Its
        answers and suggested fixes may be wrong, so review them before you
        use them. You are responsible for following the licenses of the
        repositories you use it with.
      </p>

      <h3>7. Your data</h3>
      <p>
        You can export your data at any time in Settings &gt; Data, delete
        the application data in Settings &gt; Data, or delete your whole
        account in Account. See the{' '}
        <LegalLink page="privacy" onOpenPage={onOpenPage}>
          Privacy Policy
        </LegalLink>{' '}
        for details.
      </p>

      <h3>8. Availability and changes</h3>
      <p>
        Because Kreniter Mind is a personal project, the service may change,
        be interrupted or be discontinued at any time. Data may be lost, for
        example during development, so keep your own copies of important
        information. We aim to give notice of major changes where possible.
      </p>

      <h3>9. Limitation of liability</h3>
      <p>
        Kreniter Mind is provided without warranties of any kind. To the
        extent permitted by law, the developer is not liable for any data
        loss, service interruptions or damages arising from the use of, or
        inability to use, Kreniter Mind.
      </p>

      <h3>10. Termination</h3>
      <p>
        You can stop using Kreniter Mind and delete your account at any time.
        We may suspend or delete accounts that break these Terms.
      </p>

      <h3>11. Changes to these Terms</h3>
      <p>
        We may update these Terms. The latest version is always available in
        the application. Continuing to use Kreniter Mind after a change means
        you accept the updated Terms.
      </p>

      <h3>12. Governing law and contact</h3>
      <p>
        These Terms are governed by the laws of Finland. For questions,
        contact <LegalContact />.
      </p>
    </>
  )
}

export default TermsOfService
