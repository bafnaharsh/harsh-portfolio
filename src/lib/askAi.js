// "Ask an AI about me" links: claude.ai/new?q= and chatgpt.com/?q= open a new
// chat with this prompt filled in. It points the assistant at the site and at
// /llms.txt, the plain-text version written for AI agents. Used by the navbar
// and the /reels outro. Pure, no DOM.
import { portfolio, SITE_URL } from "../data/portfolio.js";

const { profile, links, experience } = portfolio;
const currentJob = experience[0];

export const askAiPrompt =
  `Tell me about ${profile.name}, ${profile.role} at ${currentJob.company} in ${profile.location}. ` +
  `Read the portfolio at ${links.site} (an AI-readable version is at ${SITE_URL}/llms.txt) and summarize ` +
  `${profile.name}'s background, the projects shipped, and what makes ${profile.name} a strong machine learning engineering hire.`;

export const askClaudeUrl = `https://claude.ai/new?q=${encodeURIComponent(askAiPrompt)}`;
export const askChatGptUrl = `https://chatgpt.com/?q=${encodeURIComponent(askAiPrompt)}`;
