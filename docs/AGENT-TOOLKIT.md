# AWS Agent Toolkit: Amplify skill, install and proof

Sources:
- https://docs.aws.amazon.com/amplify/latest/userguide/deploy-with-ai-agents.html
- https://docs.aws.amazon.com/agent-toolkit/latest/userguide/aws-cli.html

## What it is
A "skill" is a set of instructions for an AI coding agent (Kiro, Cursor, Claude Code or Devin). The `aws-amplify` skill
(v3 as of Dec 9, 2026) teaches the agent the `aws amplifygen3` commands to create, deploy and run Amplify apps. The AWS CLI
installs the skill into each agent's config folder (for example `~/.kiro/skills/aws-amplify/` or `~/.cursor/...`).

## Install
Prerequisites: AWS CLI v2 2.35.0 or later, Node 22.12 or later, one supported coding agent installed, and AWS credentials (only needed for deploys).

```bash
aws agent-toolkit add-skill --skill-name aws-amplify        # all detected agents
aws agent-toolkit add-skill --skill-name aws-amplify --agent kiro   # one agent
aws agent-toolkit list-installed-skills                     # proof: name, agent, file path
# optional wizard that also sets up the AWS MCP server:
aws configure agent-toolkit
```
Restart the agent afterwards. Then, in the project folder, prompt: "Deploy my app to Amplify and give me the preview URL."
The agent runs `aws amplifygen3 create --name dream-builder` and `aws amplifygen3 deploy`.

## Checked on the box (Dec 9, 2026)
- AWS CLI 2.43.5 is installed in the user's home folder (`~/.local/bin/aws`). No credentials are configured.
- `aws agent-toolkit search-skills --search-query amplify` works without credentials (needs `AWS_REGION` set) and lists `aws-amplify` v3.
- `aws agent-toolkit list-installed-skills` works without credentials and returns an empty list.
- `aws amplifygen3` is in this CLI version.
- The box has a `~/.cursor` folder, which the toolkit detects as the Cursor agent. So `add-skill` should install into it. **Not run.** That folder is shared with the box's bot setup, so it waits for a yes.
- Deploying (`aws amplifygen3 create/deploy`) needs AWS credentials on the box. **Not set up.** It needs the captain's yes.

## Proof to collect (what the rules ask for is not spelled out; this is our plan)
1. Terminal screenshot: `aws agent-toolkit add-skill --skill-name aws-amplify` output.
2. Terminal screenshot: `aws agent-toolkit list-installed-skills` showing `aws-amplify` and the agent.
3. Screenshot of the agent session where the skill drove `aws amplifygen3 create` / `deploy`, ending with the live URL.
4. Commit `amplify.jsonc` (written by `amplifygen3 create`) to the public repo.
