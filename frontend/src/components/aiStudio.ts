import { getData, addItem, deleteItem, generateId } from '../services/storage';

interface AIHistory {
  id: string;
  type: string;
  prompt: string;
  result: string;
  createdAt: string;
}

const STORAGE_KEY = 'aiStudioHistory';

const contentTypes = [
  'Business Email',
  'Call Script',
  'Follow-up Message',
  'Sales Pitch',
  'Custom Prompt'
];

export function renderAiStudio(): void {
  const content = document.getElementById('content');
  if (!content) return;

  let selectedType = 'Business Email';
  let currentPrompt = '';

  function escapeHTML(value: string): string {
    return value.replace(/[&<>"']/g, char => {
      const entities: Record<string, string> = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      };
      return entities[char];
    });
  }

  function renderPage(): void {
    const history = getData<AIHistory>(STORAGE_KEY);

    content!.innerHTML = `
      <div class="module-page">
        <div class="module-header">
          <div>
            <h2>AI Studio</h2>
            <p>Your workspace for AI-powered business content.</p>
          </div>
          <span class="status-badge success">AI Workspace</span>
        </div>

        <div class="stats-grid">
          <div class="stat-card">
            <h3>Total Generations</h3>
            <h2>${history.length}</h2>
          </div>
          <div class="stat-card">
            <h3>Content Types</h3>
            <h2>${contentTypes.length}</h2>
          </div>
          <div class="stat-card">
            <h3>Saved History</h3>
            <h2>${history.length}</h2>
          </div>
        </div>

        <div class="form-card">
          <h3>AI Content Generator</h3>
          <p>Select a content type and enter your instructions.</p>

          <div class="form-group">
            <label>Content Type</label>
            <select id="aiContentType">
              ${contentTypes.map(t => `
                <option value="${t}" ${selectedType === t ? 'selected' : ''}>${t}</option>
              `).join('')}
            </select>
          </div>

          <div class="form-group">
            <label>Your Instructions</label>
            <textarea
              id="aiPrompt"
              rows="5"
              maxlength="2000"
              placeholder="Example: Write a professional email for a customer interested in website development..."
            >${escapeHTML(currentPrompt)}</textarea>
          </div>

          <button class="primary-btn" id="generateAI">
            Generate Content
          </button>

          <div id="aiResultContainer"></div>
        </div>

        <div class="form-card">
          <div class="module-header">
            <div>
              <h3>Recent AI History</h3>
              <p>Your previously saved generated content.</p>
            </div>
          </div>

          <div id="aiHistoryList">
            ${
              history.length
                ? history.slice().reverse().map(item => `
                    <div class="activity-item">
                      <div>
                        <strong>${escapeHTML(item.type)}</strong>
                        <p>${escapeHTML(item.prompt)}</p>
                        <small>${new Date(item.createdAt).toLocaleString()}</small>
                      </div>
                      <div style="display:flex;gap:8px;">
                        <button class="action-btn" data-view="${item.id}">View</button>
                        <button class="action-btn danger" data-delete-history="${item.id}">Delete</button>
                      </div>
                    </div>
                  `).join('')
                : '<p>No AI history available yet.</p>'
            }
          </div>
        </div>
      </div>
    `;

    attachEvents();
  }

  function attachEvents(): void {
    const typeSelect = document.getElementById('aiContentType') as HTMLSelectElement;
    typeSelect.addEventListener('change', () => {
      selectedType = typeSelect.value;
    });

    const promptInput = document.getElementById('aiPrompt') as HTMLTextAreaElement;
    promptInput.addEventListener('input', () => {
      currentPrompt = promptInput.value;
    });

    document.getElementById('generateAI')?.addEventListener('click', () => {
      const prompt = promptInput.value.trim();
      if (!prompt) {
        alert('Please enter your instructions first.');
        promptInput.focus();
        return;
      }
      currentPrompt = prompt;
      const result = generateTemplate(selectedType, prompt);
      showResult(result, prompt, selectedType, true);
    });

    content!.querySelectorAll<HTMLButtonElement>('[data-view]').forEach(button => {
      button.addEventListener('click', () => {
        const item = getData<AIHistory>(STORAGE_KEY).find(entry => entry.id === button.dataset.view);
        if (!item) return;
        selectedType = item.type;
        currentPrompt = item.prompt;
        renderPage();
        // renderPage ke baad result dikhao
        setTimeout(() => {
          showResult(item.result, item.prompt, item.type, false);
          document.getElementById('aiResultContainer')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 0);
      });
    });

    content!.querySelectorAll<HTMLButtonElement>('[data-delete-history]').forEach(button => {
      button.addEventListener('click', () => {
        const id = button.dataset.deleteHistory;
        if (!id) return;
        if (confirm('Delete this history?')) {
          deleteItem<AIHistory>(STORAGE_KEY, id);
          renderPage();
        }
      });
    });
  }

  function generateTemplate(type: string, prompt: string): string {
    const business = 'DIALOR CALLING';

    switch (type) {
      case 'Business Email':
        return `Subject: Regarding Your Business Requirement

Dear Customer,

Thank you for your interest.

${prompt}

We would be happy to understand your requirements and discuss how our services can help your business.

Please let us know a convenient time to connect.

Regards,
${business}`;

      case 'Call Script':
        return `CALL SCRIPT

1. Opening:
Hello, am I speaking with the customer?

2. Introduction:
Hello, my name is [Agent Name] from ${business}.

3. Purpose:
${prompt}

4. Requirement:
Could you please share more details about your requirements?

5. Closing:
Thank you for your valuable time. Have a great day!`;

      case 'Follow-up Message':
        return `Hello [Customer Name],

I hope you are doing well.

${prompt}

Please let us know if you have any questions or need further information.

Thank you,
${business}`;

      case 'Sales Pitch':
        return `SALES PITCH

Hello [Customer Name],

We help businesses with their technology requirements.

${prompt}

Our goal is to provide a suitable solution for your business.

Would you be available for a short discussion?

Regards,
${business}`;

      default:
        return `CUSTOM CONTENT

Topic: ${prompt}

Please review and customize this content according to your business requirements.`;
    }
  }

  function showResult(result: string, prompt: string, type: string, save = true): void {
    const container = document.getElementById('aiResultContainer');
    if (!container) return;

    container.innerHTML = `
      <div class="form-group" style="margin-top:20px;">
        <label>Generated Content</label>
        <textarea id="aiGeneratedResult" rows="12">${escapeHTML(result)}</textarea>
      </div>
      <div class="form-actions">
        <button class="primary-btn" id="copyAIResult">Copy Content</button>
        ${save ? '<button class="secondary-btn" id="saveAIResult">Save to History</button>' : ''}
      </div>
      <p id="aiMessage"></p>
    `;

    document.getElementById('copyAIResult')?.addEventListener('click', async () => {
      const output = document.getElementById('aiGeneratedResult') as HTMLTextAreaElement;
      try {
        await navigator.clipboard.writeText(output.value);
        const message = document.getElementById('aiMessage');
        if (message) message.textContent = 'Content copied successfully.';
      } catch {
        output.select();
        document.execCommand('copy');
        const message = document.getElementById('aiMessage');
        if (message) message.textContent = 'Copy attempted. Please check the clipboard.';
      }
    });

    document.getElementById('saveAIResult')?.addEventListener('click', () => {
      const output = document.getElementById('aiGeneratedResult') as HTMLTextAreaElement;
      addItem<AIHistory>(STORAGE_KEY, {
        id: generateId(),
        type,
        prompt,
        result: output.value,
        createdAt: new Date().toISOString()
      });
      alert('Content saved to AI History.');
      renderPage();
    });
  }

  renderPage();
}