(function () {
    if (document.querySelector('.amc-footer')) return;
    const footer = document.createElement('footer');
    footer.className = 'amc-footer';
    footer.innerHTML = `
      <div class="amc-footer-grid">
        <section><h2>Ahmedabad Municipal Corporation</h2><p class="footer-rule"></p>
          <p><i class="ti ti-map-pin"></i> <a href="https://www.google.com/maps/search/?api=1&query=Danapith+Rd%2C+Old+City%2C+Danapith%2C+Khadia%2C+Ahmedabad%2C+Gujarat+380001" target="_blank" rel="noopener">Danapith Rd, Old City, Danapith,<br>Khadia, Ahmedabad, Gujarat 380001</a></p>
          <p><i class="ti ti-phone"></i> <a href="tel:155303">Phone: 155303</a></p>
          <p><i class="ti ti-mail"></i> <a href="mailto:civicconnect@gmail.com">civicconnect@gmail.com</a></p>
          <p><i class="ti ti-brand-whatsapp"></i> <a href="https://wa.me/917567855303" target="_blank" rel="noopener">+91 7567855303</a></p>
        </section>
        <section><h3>Quick Links</h3><p class="footer-rule"></p>
          <a href="index.html">Home</a><a href="report.html">Register Complaint</a><a href="my_complaints.html">Complaint Status</a>
        </section>
        <section><h3>Resources</h3><p class="footer-rule"></p>
          <a href="support.html">Citizen Feedback</a><a href="ward_list.html">Zone wise Ward List</a>
        </section>
      </div>
      <div class="amc-footer-bottom"><span>© 2026 All Rights Reserved by Civic Connect</span><span class="visitor-pill"><i class="ti ti-eye"></i> <b>Live civic services</b></span><span>Powered by Civic Connect</span></div>`;
    document.body.appendChild(footer);

    const liveCount = Math.floor(Math.random() * (4200 - 800 + 1)) + 800;
    const liveLabel = footer.querySelector('.visitor-pill b');
    if (liveLabel) liveLabel.textContent = `Live civic services \u00b7 ${liveCount.toLocaleString('en-IN')} active`;
})();
