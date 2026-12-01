
import type { Contact } from '../types/models';
import { getData, deleteItem } from '../services/storage';
import { moduleRequest, syncRows, storeRow, saveModuleRow, deleteModuleRow, rowText } from '../services/moduleApi';

const STORAGE_KEY = 'contacts';

function fromRow(row: Record<string, unknown>): Contact {
  return {
    id: rowText(row, 'id'),
    name: rowText(row, 'name'),
    phone: rowText(row, 'phone'),
    email: rowText(row, 'email'),
    company: rowText(row, 'company'),
    designation: rowText(row, 'designation'),
    category: rowText(row, 'category'),
    notes: rowText(row, 'notes'),
    createdAt: rowText(row, 'created_at')
  };
}


function escapeHTML(value: string): string {
  return String(value ?? '').replace(/[&<>"']/g, char => {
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

function renderContactList(filterText = ''): string {
  const contacts = getData<Contact>(STORAGE_KEY);
  const search = filterText.toLowerCase();

  const filtered = contacts.filter(contact =>
    [
      contact.name,
      contact.phone,
      contact.email,
      contact.company,
      contact.designation,
      contact.category
    ].some(value => (value || '').toLowerCase().includes(search))
  );

  const rows = filtered.map(contact => `
    <tr data-id="${escapeHTML(contact.id)}">
      <td>${escapeHTML(contact.id)}</td>
      <td>${escapeHTML(contact.name)}</td>
      <td>${escapeHTML(contact.phone)}</td>
      <td>${escapeHTML(contact.email)}</td>
      <td>${escapeHTML(contact.company)}</td>
      <td>${escapeHTML(contact.designation)}</td>
      <td>${escapeHTML(contact.category)}</td>
      <td>
        <button class="btn-primary btn-sm" data-action="view">View</button>
        <button class="btn-primary btn-sm" data-action="edit">Edit</button>
        <button class="btn-primary btn-sm" data-action="delete">Delete</button>
        <button class="btn-primary btn-sm" data-action="call">Call</button>
      </td>
    </tr>
  `).join('');

  return `
    <div class="toolbar">
      <input
        type="text"
        id="contact-search"
        placeholder="Search by name, phone, email or company..."
        class="search"
        value="${escapeHTML(filterText)}"
      />
      <button class="btn-primary" id="add-contact-btn">
        + Add New Contact
      </button>
    </div>

    <p>Total Contacts: <strong>${filtered.length}</strong></p>

    <table class="table">
      <thead>
        <tr>
          <th>ID</th>
          <th>Name</th>
          <th>Phone</th>
          <th>Email</th>
          <th>Company</th>
          <th>Designation</th>
          <th>Category</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        ${rows || '<tr><td colspan="8">No contacts found.</td></tr>'}
      </tbody>
    </table>
  `;
}

function renderContactForm(contact?: Contact): string {
  const isEdit = !!contact;

  return `
    <h2>${isEdit ? 'Edit Contact' : 'Add New Contact'}</h2>

    <form id="contact-form">
      ${isEdit ? `
        <input type="hidden" name="id" value="${escapeHTML(contact.id)}"/>
      ` : ''}

      <label>
        Name:
        <input type="text" name="name"
          value="${escapeHTML(contact?.name || '')}" required />
      </label>
      <br/>

      <label>
        Phone:
        <input type="tel" name="phone"
          value="${escapeHTML(contact?.phone || '')}" required />
      </label>
      <br/>

      <label>
        Email:
        <input type="email" name="email"
          value="${escapeHTML(contact?.email || '')}" required />
      </label>
      <br/>

      <label>
        Company:
        <input type="text" name="company"
          value="${escapeHTML(contact?.company || '')}" />
      </label>
      <br/>

      <label>
        Designation:
        <input type="text" name="designation"
          value="${escapeHTML(contact?.designation || '')}" />
      </label>
      <br/>

      <label>
        Category:
        <input type="text" name="category"
          value="${escapeHTML(contact?.category || '')}" />
      </label>
      <br/>

      <label>
        Notes:
        <br/>
        <textarea name="notes">${escapeHTML(contact?.notes || '')}</textarea>
      </label>
      <br/>

      <button class="btn-primary" type="submit">
        ${isEdit ? 'Save Changes' : 'Create Contact'}
      </button>

      <button type="button" id="cancel-contact" class="btn-primary">
        Cancel
      </button>
    </form>
  `;
}

function renderContactDetails(contact: Contact): string {
  return `
    <h2>Contact Details</h2>
    <p><strong>ID:</strong> ${escapeHTML(contact.id)}</p>
    <p><strong>Name:</strong> ${escapeHTML(contact.name)}</p>
    <p><strong>Phone:</strong> ${escapeHTML(contact.phone)}</p>
    <p><strong>Email:</strong> ${escapeHTML(contact.email)}</p>
    <p><strong>Company:</strong> ${escapeHTML(contact.company)}</p>
    <p><strong>Designation:</strong> ${escapeHTML(contact.designation)}</p>
    <p><strong>Category:</strong> ${escapeHTML(contact.category)}</p>
    <p><strong>Notes:</strong> ${escapeHTML(contact.notes)}</p>
    <p><strong>Created:</strong> ${new Date(contact.createdAt).toLocaleString()}</p>

    <button class="btn-primary" id="back-to-contacts">
      Back to List
    </button>
  `;
}

function validateContactForm(form: HTMLFormElement): string[] {
  const errors: string[] = [];

  const name = (form.elements.namedItem('name') as HTMLInputElement).value.trim();
  const phone = (form.elements.namedItem('phone') as HTMLInputElement).value.trim();
  const email = (form.elements.namedItem('email') as HTMLInputElement).value.trim();

  if (!name) errors.push('Name is required');

  if (!phone) {
    errors.push('Phone is required');
  } else if (!/^[+]?\d{7,15}$/.test(phone)) {
    errors.push('Phone format is invalid');
  }

  if (!email) {
    errors.push('Email is required');
  } else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    errors.push('Email format is invalid');
  }

  return errors;
}

export function renderContacts(): void {
  const content = document.getElementById('content');

  if (!content) {
    console.error('Content element not found');
    return;
  }

  let currentSearch = '';

  let busy = false;

  function showList(): void {
    content!.innerHTML = `
      <h2>Contact Management</h2>
      ${renderContactList(currentSearch)}
    `;
  }

  function showForm(contact?: Contact): void {
    content!.innerHTML = renderContactForm(contact);
  }

  async function handleSubmit(form: HTMLFormElement): Promise<void> {
    const errors = validateContactForm(form);

    if (errors.length > 0) {
      alert('Please fix the following errors:\n' + errors.join('\n'));
      return;
    }

    const formData = new FormData(form);
    const id = (formData.get('id') as string | null) || null;

    const existingContact = id
      ? getData<Contact>(STORAGE_KEY).find(item => item.id === id)
      : undefined;

    if (id && !existingContact) {
      alert('Contact not found. Please refresh and try again.');
      showList();
      return;
    }

    const newContact: Contact = {
      id: id || '',
      name: String(formData.get('name') || '').trim(),
      phone: String(formData.get('phone') || '').trim(),
      email: String(formData.get('email') || '').trim(),
      company: String(formData.get('company') || '').trim(),
      designation: String(formData.get('designation') || '').trim(),
      category: String(formData.get('category') || '').trim(),
      notes: String(formData.get('notes') || '').trim(),
      createdAt: existingContact?.createdAt || new Date().toISOString()
    };

    if (busy) return;
    busy = true;
    try {
      const row = await saveModuleRow(STORAGE_KEY, id || '', {
        name: newContact.name,
        phone: newContact.phone,
        email: newContact.email,
        company: newContact.company,
        designation: newContact.designation,
        category: newContact.category,
        notes: newContact.notes,
      });
      storeRow(STORAGE_KEY, fromRow(row), id || '');
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Save failed.');
      return;
    } finally {
      busy = false;
    }
    if (!form.isConnected) return;

    currentSearch = '';
    showList();
  }

  // Single event delegation: no duplicate listeners on refresh.
  content.onclick = async (event: MouseEvent) => {
    if (busy) return;
    const target = event.target as HTMLElement;
    const button = target.closest('button') as HTMLButtonElement | null;

    if (!button) return;

    if (button.id === 'add-contact-btn') {
      showForm();
      return;
    }

    if (button.id === 'cancel-contact' || button.id === 'back-to-contacts') {
      currentSearch = '';
      showList();
      return;
    }

    const action = button.dataset.action;
    if (!action) return;

    const row = button.closest('tr');
    const id = row?.getAttribute('data-id');

    if (!id) return;

    const contact = getData<Contact>(STORAGE_KEY).find(item => item.id === id);

    if (!contact) {
      alert('Contact not found.');
      showList();
      return;
    }

    if (action === 'view') {
      content!.innerHTML = renderContactDetails(contact);
    } else if (action === 'edit') {
      showForm(contact);
    } else if (action === 'delete') {
      if (confirm(`Delete contact "${contact.name}"?`)) {
        const previousView = content!.firstElementChild;
        busy = true;
        try {
          await deleteModuleRow(STORAGE_KEY, id);
          deleteItem<Contact>(STORAGE_KEY, id);
          if (previousView?.isConnected) showList();
        } catch (error) {
          alert(error instanceof Error ? error.message : 'Delete failed.');
        } finally {
          busy = false;
        }
      }
    } else if (action === 'call') {
      alert(`Calling ${contact.phone} (demo mode). Real calling requires telephony integration.`);
    }
  };

  content.oninput = (event: Event) => {
    const target = event.target as HTMLInputElement;

    if (target.id === 'contact-search') {
      currentSearch = target.value;
      const cursorPosition = target.selectionStart;

      showList();

      const searchInput = content!.querySelector('#contact-search') as HTMLInputElement;
      searchInput.focus();
      searchInput.setSelectionRange(cursorPosition, cursorPosition);
    }
  };

  content.onsubmit = (event: SubmitEvent) => {
    const target = event.target as HTMLFormElement;

    if (target.id !== 'contact-form') return;

    event.preventDefault();
    void handleSubmit(target);
  };

  content.innerHTML = '<p>Loading records…</p>';
  const loadingView = content.firstElementChild;
  busy = true;
  void (async () => {
    try {
      const rows = await moduleRequest<Record<string, unknown>[]>(STORAGE_KEY);
      syncRows(STORAGE_KEY, rows.map(fromRow));
    } catch (error) {
      if (loadingView?.isConnected) {
        alert(error instanceof Error ? error.message : 'List could not load.');
      }
    } finally {
      busy = false;
      if (loadingView?.isConnected) showList();
    }
  })();
}
