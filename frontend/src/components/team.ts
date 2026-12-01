
import {
  getData,
  addItem,
  updateItem,
  deleteItem,
  generateId
} from '../services/storage';

interface TeamMember {
  id: string;
  employeeId: string;
  name: string;
  email: string;
  phone: string;
  extension: string;
  role: 'Admin' | 'Team Leader' | 'Calling Agent' | 'Support Agent';
  department: string;
  skills: string;
  availability: 'Available' | 'Busy' | 'Break' | 'Offline';
  callStatus: 'Idle' | 'On Call' | 'After Call Work';
  status: 'Active' | 'Inactive';
  createdAt: string;
}

const STORAGE_KEY = 'teamMembers';

export function renderTeam(): void {
  const content = document.getElementById('content');
  if (!content) return;

  let searchText = '';
  let roleFilter = 'All';
  let availabilityFilter = 'All';

  function escapeHTML(value: string): string {
    return value.replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[char] || char);
  }

  function getMembers(): TeamMember[] {
    return getData<TeamMember>(STORAGE_KEY);
  }

  function renderPage(): void {
    const members = getMembers();

    const filtered = members.filter(member => {
      const search = searchText.toLowerCase();

      const matchesSearch =
        member.name.toLowerCase().includes(search) ||
        member.employeeId.toLowerCase().includes(search) ||
        member.email.toLowerCase().includes(search) ||
        member.phone.includes(search);

      const matchesRole =
        roleFilter === 'All' || member.role === roleFilter;

      const matchesAvailability =
        availabilityFilter === 'All' ||
        member.availability === availabilityFilter;

      return matchesSearch && matchesRole && matchesAvailability;
    });

    content!.innerHTML = `
      <div class="module-page">
        <div class="module-header">
          <div>
            <h2>Team Management</h2>
            <p>Manage employees, calling agents and team availability.</p>
          </div>
          <button class="primary-btn" id="addMemberBtn">
            + Add Team Member
          </button>
        </div>

        <div class="stats-grid">
          <div class="stat-card">
            <h3>Total Members</h3>
            <h2>${members.length}</h2>
          </div>

          <div class="stat-card">
            <h3>Available</h3>
            <h2>${members.filter(m => m.availability === 'Available' && m.status === 'Active').length}</h2>
          </div>

          <div class="stat-card">
            <h3>Busy / On Call</h3>
            <h2>${members.filter(m => m.callStatus === 'On Call' || m.availability === 'Busy').length}</h2>
          </div>

          <div class="stat-card">
            <h3>Inactive</h3>
            <h2>${members.filter(m => m.status === 'Inactive').length}</h2>
          </div>
        </div>

        <div class="module-toolbar">
          <input
            type="text"
            id="teamSearch"
            placeholder="Search name, employee ID, email..."
            value="${escapeHTML(searchText)}"
          />

          <select id="roleFilter">
            ${['All','Admin','Team Leader','Calling Agent','Support Agent'].map(role => `
              <option value="${role}" ${roleFilter === role ? 'selected' : ''}>
                ${role === 'All' ? 'All Roles' : role}
              </option>
            `).join('')}
          </select>

          <select id="availabilityFilter">
            ${['All','Available','Busy','Break','Offline'].map(status => `
              <option value="${status}" ${availabilityFilter === status ? 'selected' : ''}>
                ${status === 'All' ? 'All Availability' : status}
              </option>
            `).join('')}
          </select>
        </div>

        <div class="table-container">
          <table class="data-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Employee ID</th>
                <th>Role</th>
                <th>Phone / Extension</th>
                <th>Availability</th>
                <th>Call Status</th>
                <th>Account</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              ${
                filtered.length
                  ? filtered.map(member => `
                    <tr>
                      <td>
                        <strong>${escapeHTML(member.name)}</strong>
                        <br>
                        <small>${escapeHTML(member.email)}</small>
                      </td>

                      <td>${escapeHTML(member.employeeId)}</td>
                      <td>${escapeHTML(member.role)}</td>

                      <td>
                        ${escapeHTML(member.phone)}
                        <br>
                        <small>Ext: ${escapeHTML(member.extension || '-')}</small>
                      </td>

                      <td>
                        <span class="status-badge ${member.availability === 'Available' ? 'success' : 'inactive'}">
                          ${member.availability}
                        </span>
                      </td>

                      <td>${escapeHTML(member.callStatus)}</td>

                      <td>${member.status}</td>

                      <td>
                        <button class="action-btn" data-edit="${member.id}">Edit</button>
                        <button class="action-btn" data-delete="${member.id}">Delete</button>
                      </td>
                    </tr>
                  `).join('')
                  : '<tr><td colspan="8" style="text-align:center;padding:25px;">No team members found.</td></tr>'
              }
            </tbody>
          </table>
        </div>

        <div id="teamFormContainer"></div>
      </div>
    `;

    attachEvents();
  }

  function showForm(member?: TeamMember): void {
    const container = document.getElementById('teamFormContainer');
    if (!container) return;

    const isEdit = Boolean(member);

    container.innerHTML = `
      <div class="form-card">
        <h3>${isEdit ? 'Edit Team Member' : 'Add Team Member'}</h3>

        <form id="teamForm">

          <div class="form-group">
            <label>Full Name *</label>
            <input id="memberName" required maxlength="100"
              value="${escapeHTML(member?.name || '')}"
              placeholder="Enter employee name">
          </div>

          <div class="form-group">
            <label>Employee ID *</label>
            <input id="employeeId" required maxlength="30"
              value="${escapeHTML(member?.employeeId || '')}"
              placeholder="EMP001">
          </div>

          <div class="form-group">
            <label>Email *</label>
            <input type="email" id="memberEmail" required
              value="${escapeHTML(member?.email || '')}"
              placeholder="employee@example.com">
          </div>

          <div class="form-group">
            <label>Phone Number *</label>
            <input type="tel" id="memberPhone" required
              value="${escapeHTML(member?.phone || '')}"
              placeholder="Enter phone number">
          </div>

          <div class="form-group">
            <label>Calling Extension</label>
            <input id="memberExtension"
              value="${escapeHTML(member?.extension || '')}"
              placeholder="Example: 101">
          </div>

          <div class="form-group">
            <label>Role *</label>
            <select id="memberRole" required>
              ${['Admin','Team Leader','Calling Agent','Support Agent'].map(role => `
                <option value="${role}" ${member?.role === role ? 'selected' : ''}>
                  ${role}
                </option>
              `).join('')}
            </select>
          </div>

          <div class="form-group">
            <label>Department</label>
            <select id="memberDepartment">
              ${['Calling','Sales','Support','Technical','Management'].map(department => `
                <option value="${department}" ${member?.department === department ? 'selected' : ''}>
                  ${department}
                </option>
              `).join('')}
            </select>
          </div>

          <div class="form-group">
            <label>Skills</label>
            <input id="memberSkills"
              value="${escapeHTML(member?.skills || '')}"
              placeholder="Sales, Customer Support, Telecalling">
          </div>

          <div class="form-group">
            <label>Availability</label>
            <select id="memberAvailability">
              ${['Available','Busy','Break','Offline'].map(status => `
                <option value="${status}" ${member?.availability === status || (!member && status === 'Available') ? 'selected' : ''}>
                  ${status}
                </option>
              `).join('')}
            </select>
          </div>

          <div class="form-group">
            <label>Call Status</label>
            <select id="memberCallStatus">
              ${['Idle','On Call','After Call Work'].map(status => `
                <option value="${status}" ${member?.callStatus === status || (!member && status === 'Idle') ? 'selected' : ''}>
                  ${status}
                </option>
              `).join('')}
            </select>
          </div>

          <div class="form-group">
            <label>Account Status</label>
            <select id="memberStatus">
              <option value="Active" ${member?.status !== 'Inactive' ? 'selected' : ''}>Active</option>
              <option value="Inactive" ${member?.status === 'Inactive' ? 'selected' : ''}>Inactive</option>
            </select>
          </div>

          <div class="form-actions">
            <button type="submit" class="primary-btn">
              ${isEdit ? 'Update Member' : 'Save Member'}
            </button>
            <button type="button" class="secondary-btn" id="cancelMember">
              Cancel
            </button>
          </div>
        </form>
      </div>
    `;

    document.getElementById('cancelMember')?.addEventListener('click', () => {
      container.innerHTML = '';
    });

    document.getElementById('teamForm')?.addEventListener('submit', event => {
      event.preventDefault();

      const name = (document.getElementById('memberName') as HTMLInputElement).value.trim();
      const employeeId = (document.getElementById('employeeId') as HTMLInputElement).value.trim();
      const email = (document.getElementById('memberEmail') as HTMLInputElement).value.trim();
      const phone = (document.getElementById('memberPhone') as HTMLInputElement).value.trim();
      const extension = (document.getElementById('memberExtension') as HTMLInputElement).value.trim();
      const role = (document.getElementById('memberRole') as HTMLSelectElement).value as TeamMember['role'];
      const department = (document.getElementById('memberDepartment') as HTMLSelectElement).value;
      const skills = (document.getElementById('memberSkills') as HTMLInputElement).value.trim();
      const availability = (document.getElementById('memberAvailability') as HTMLSelectElement).value as TeamMember['availability'];
      const callStatus = (document.getElementById('memberCallStatus') as HTMLSelectElement).value as TeamMember['callStatus'];
      const status = (document.getElementById('memberStatus') as HTMLSelectElement).value as TeamMember['status'];

      if (!name || !employeeId || !email || !phone) {
        alert('Please fill all required fields.');
        return;
      }

      const duplicate = getMembers().some(existing =>
        existing.employeeId.toLowerCase() === employeeId.toLowerCase() &&
        existing.id !== member?.id
      );

      if (duplicate) {
        alert('This Employee ID already exists.');
        return;
      }

      const memberData: TeamMember = {
        id: member?.id || generateId(),
        employeeId,
        name,
        email,
        phone,
        extension,
        role,
        department,
        skills,
        availability,
        callStatus,
        status,
        createdAt: member?.createdAt || new Date().toISOString()
      };

      if (member) {
        updateItem<TeamMember>(STORAGE_KEY, memberData);
      } else {
        addItem<TeamMember>(STORAGE_KEY, memberData);
      }

      renderPage();
    });
  }

  function attachEvents(): void {
    document.getElementById('addMemberBtn')?.addEventListener('click', () => {
      showForm();
    });

    document.getElementById('teamSearch')?.addEventListener('input', event => {
      searchText = (event.target as HTMLInputElement).value;
      renderPage();

      const input = document.getElementById('teamSearch') as HTMLInputElement;
      input.focus();
      input.setSelectionRange(searchText.length, searchText.length);
    });

    document.getElementById('roleFilter')?.addEventListener('change', event => {
      roleFilter = (event.target as HTMLSelectElement).value;
      renderPage();
    });

    document.getElementById('availabilityFilter')?.addEventListener('change', event => {
      availabilityFilter = (event.target as HTMLSelectElement).value;
      renderPage();
    });

    content!.querySelectorAll<HTMLButtonElement>('[data-edit]').forEach(button => {
      button.addEventListener('click', () => {
        const member = getMembers().find(m => m.id === button.dataset.edit);
        if (member) showForm(member);
      });
    });

    content!.querySelectorAll<HTMLButtonElement>('[data-delete]').forEach(button => {
      button.addEventListener('click', () => {
        const id = button.dataset.delete;
        if (!id) return;

        const member = getMembers().find(m => m.id === id);

        if (member?.callStatus === 'On Call') {
          alert('This member is currently on a call. End the call before deleting.');
          return;
        }

        if (confirm('Are you sure you want to delete this team member?')) {
          deleteItem<TeamMember>(STORAGE_KEY, id);
          renderPage();
        }
      });
    });
  }

  renderPage();
}
