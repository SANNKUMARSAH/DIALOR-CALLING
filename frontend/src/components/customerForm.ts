// src/components/customerForm.ts - FINAL with EDIT support
// Add + Edit dono isi form se hoga

export function openAddCustomerModal(onSave: (c: any) => void, existing?: any) {
  if (document.getElementById('addCustomerModal')) return;
  const isEdit = !!existing;
  const overlay = document.createElement('div');
  overlay.id = 'addCustomerModal';
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-box">
      <div class="modal-head">
        <div><h2>${isEdit ? 'Edit Customer' : 'Add New Customer'}</h2><p class="muted">${isEdit ? 'Customer ki details update karo' : 'Enter the details to create a new customer in your system'}</p></div>
        <button class="close-btn" id="closeModalBtn">✕</button>
      </div>
      <form id="addCustomerForm">
        <div class="form-row">
          <label>Name *<input id="fName" placeholder="Enter customer name" required value="${existing?.name || ''}" /></label>
          <label>Phone *<input id="fPhone" placeholder="+1 (555) 000-0000" required value="${existing?.phone || ''}" /></label>
        </div>
        <div class="form-row">
          <label>Email *<input id="fEmail" type="email" placeholder="customer@email.com" required value="${existing?.email || ''}" /></label>
          <label>Company<input id="fCompany" placeholder="Enter company name" value="${existing?.company || ''}" /></label>
        </div>
        <label>Address<input id="fAddress" placeholder="Enter address, city, state, ZIP code" value="${existing?.address || ''}" /></label>
        <label>Status *
          <select id="fStatus" required>
            <option value="">Select status</option>
            <option ${existing?.status==='Active'?'selected':''}>Active</option>
            <option ${existing?.status==='Lead'?'selected':''}>Lead</option>
            <option ${existing?.status==='Inactive'?'selected':''}>Inactive</option>
          </select>
        </label>
        <label>Notes<textarea id="fNotes" rows="2" placeholder="Add any additional notes about the customer...">${existing?.notes || ''}</textarea></label>
        <p id="formError" class="form-error" style="display:none"></p>
        <div class="modal-actions">
          <button type="button" class="cancel-btn" id="cancelBtn">Cancel</button>
          <button type="submit" class="save-btn">${isEdit ? '💾 Update Customer' : '+ Save Customer'}</button>
        </div>
      </form>
    </div>
  `;
  document.body.appendChild(overlay);
  const close = () => overlay.remove();
  document.getElementById('closeModalBtn')!.onclick = close;
  document.getElementById('cancelBtn')!.onclick = close;
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  document.getElementById('addCustomerForm')!.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = (document.getElementById('fName') as HTMLInputElement).value.trim();
    const phone = (document.getElementById('fPhone') as HTMLInputElement).value.trim();
    const email = (document.getElementById('fEmail') as HTMLInputElement).value.trim();
    const company = (document.getElementById('fCompany') as HTMLInputElement).value.trim();
    const address = (document.getElementById('fAddress') as HTMLInputElement).value.trim();
    const status = (document.getElementById('fStatus') as HTMLSelectElement).value;
    const notes = (document.getElementById('fNotes') as HTMLTextAreaElement).value.trim();
    const err = document.getElementById('formError')!;
    if (!name || !phone || !email || !status) {
      err.style.display = 'block'; err.textContent = '⚠️ Please fill Name, Phone, Email aur Status!';
      return;
    }
    if (!email.includes('@')) { err.style.display = 'block'; err.textContent = '⚠️ Sahi email daalo bhai!'; return; }
    onSave({ ...(existing || {}), name, phone, email, company, address, status, notes, created: existing?.created || new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }) });
    close();
  });
}
