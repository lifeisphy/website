
document.addEventListener('DOMContentLoaded', function() {
    // select multiple classes
    let all_ele = ['Theorem','Proposition','Proof','Remarks','Example','Definition'].map(cls => "." + cls.toLowerCase() + '-block').join(', ');
    var block_elements = document.querySelectorAll(all_ele);
    block_elements.forEach(function(element) {
        // when clicked, toggle the display of its inner elements
        element.addEventListener('click', function() {
            for(let child of element.children) {
                if(child.style.display === 'none') {
                    child.style.display = '';
                } else {
                    child.style.display = 'none';
                }
            }
        });
    });
});