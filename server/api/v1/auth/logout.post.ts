import { getSessionCookieOptions } from '../../../utils/supabaseClient'

export default defineEventHandler(async (event) => {
  const { maxAge: _maxAge, ...cookieOpts } = getSessionCookieOptions(event)
  deleteCookie(event, 'session_user_id', cookieOpts)
  return {
    success: true
  }
})
