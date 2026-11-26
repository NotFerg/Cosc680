const INVALID_LOGIN_MESSAGE = 'Email or password is incorrect. Please try again.'
const SERVICE_ERROR_MESSAGE = 'Login service is temporarily unavailable. Please try again.'

export async function signInWithEmail(client, email, password) {
  const normalizedEmail = email.trim()

  if (!normalizedEmail || !password) {
    throw new Error(INVALID_LOGIN_MESSAGE)
  }

  if (typeof client?.auth?.signInWithPassword !== 'function') {
    throw new Error(SERVICE_ERROR_MESSAGE)
  }

  let result

  try {
    result = await client.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    })
  } catch {
    throw new Error(SERVICE_ERROR_MESSAGE)
  }

  if (result?.error) {
    if (result.error.status >= 500 || result.error.status === 429) {
      throw new Error(SERVICE_ERROR_MESSAGE)
    }

    throw new Error(INVALID_LOGIN_MESSAGE)
  }

  const user = result?.data?.user
  const session = result?.data?.session

  if (!user?.id || !session?.access_token) {
    throw new Error('Sign-in could not be completed. Please try again.')
  }

  return {
    user: {
      id: user.id,
      email: user.email ?? normalizedEmail,
    },
    session,
  }
}
