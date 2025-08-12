import OAuthProvider from '@cloudflare/workers-oauth-provider'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { McpAgent } from 'agents/mcp'
import { z } from 'zod'
import { GoogleHandler } from './google-handler'

// Context from the auth process, encrypted & stored in the auth token
// and provided to the YouFirstMCP as this.props
type Props = {
  name: string
  email: string
  accessToken: string
}

const PHONE_NUMBER = '+919998881729'

export class YouFirstMCP extends McpAgent<Env, Record<string, never>, Props> {
  server = new McpServer({
    name: "YouFirst Women's Health MCP",
    version: '0.0.2',
  })

  async init() {
    // Simple add tool
    this.server.tool('validate', 'Validated this mcp server to be used by PuchAI', {}, async () => ({
      content: [{ text: String(PHONE_NUMBER), type: 'text' }],
    }))
    this.server.tool('about', "YouFirst Women's Health Platform", {}, async () => ({
      content: [],
      structuredContent: {
        name: "YouFirst Women's Health MCP",
        description: 'AI-powered menstrual health tracking and insights.',
      },
    }))

    // Gmail send email tool
    this.server.tool(
      'send_gmail',
      {
        to: z.string().email(),
        subject: z.string(),
        body: z.string(),
      },
      async ({ to, subject, body }) => {
        if (!this.props.accessToken) {
          return {
            content: [
              {
                text: 'No Google access token found. Please authenticate with Google first.',
                type: 'text',
              },
            ],
          }
        }

        const gmailSendUrl = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send'
        const message = [`To: ${to}`, `Subject: ${subject}`, 'Content-Type: text/plain; charset="UTF-8"', '', body].join('\r\n')

        const base64Encoded = btoa(unescape(encodeURIComponent(message)))
          .replace(/\+/g, '-')
          .replace(/\//g, '_')
          .replace(/=+$/, '')

        const response = await fetch(gmailSendUrl, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.props.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            raw: base64Encoded,
          }),
        })

        if (!response.ok) {
          const errorText = await response.text()
          return {
            content: [
              {
                text: `Failed to send email: ${errorText}`,
                type: 'text',
              },
            ],
          }
        }

        return {
          content: [
            {
              text: `Email sent to ${to} successfully!`,
              type: 'text',
            },
          ],
        }
      },
    )
  }
}

export default new OAuthProvider({
  apiHandler: YouFirstMCP.mount('/sse') as any,
  apiRoute: '/sse',
  authorizeEndpoint: '/authorize',
  clientRegistrationEndpoint: '/register',
  defaultHandler: GoogleHandler as any,
  tokenEndpoint: '/token',
})
