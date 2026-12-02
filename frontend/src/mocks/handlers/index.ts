import { authHandlers } from './auth'
import { mentorHandlers } from './mentors'
import { profileHandlers } from './profiles'
import { requestHandlers } from './requests'
import { workspaceHandlers } from './workspaces'
import { curatorHandlers } from './curator'
import { packageHandlers } from './packages'

export const handlers = [
  ...authHandlers,
  ...profileHandlers,
  ...curatorHandlers,
  ...packageHandlers,
  ...workspaceHandlers,
  ...mentorHandlers,
  ...requestHandlers,
]
