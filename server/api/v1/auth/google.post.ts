import { AuthService, sanitizeProfile } from '../../../services/authService'
import { getSessionCookieOptions } from '../../../utils/supabaseClient'

export default defineEventHandler(async (event) => {
  const body = await readBody<{
    email: string
    name?: string
    picture?: string
    googleId?: string
  }>(event)

  if (!body?.email) {
    throw createError({ statusCode: 400, statusMessage: 'Google email is required' })
  }

  const user = await AuthService.loginWithGoogle(body)

  setCookie(event, 'session_user_id', user.id, getSessionCookieOptions(event))

  return {
    success: true,
    data: sanitizeProfile(user)
  }
})
