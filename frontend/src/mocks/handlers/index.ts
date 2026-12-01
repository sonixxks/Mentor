import { authHandlers } from './auth'
import { mentorHandlers } from './mentors'
import { profileHandlers } from './profiles'
import { requestHandlers } from './requests'
import { workspaceHandlers } from './workspaces'
import { curatorHandlers } from './curator'

export const handlers = [
  ...authHandlers,
  ...profileHandlers,
  ...curatorHandlers,
  ...workspaceHandlers,
  ...mentorHandlers,
  ...requestHandlers,
]
