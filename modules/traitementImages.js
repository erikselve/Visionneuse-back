const fs = require('fs');
const mediaBDD = require('../models/media.js')
const {PATH_IMAGE, CHEMIN_TEMP_UPLOAD} = require('../data/config.js')
const { genereNom, sansExtension} = require('./genereNom.js')
const {genereMiniature} = require('./genereMiniature.js')
const { decrementeTagsMedia } = require('../actions/tag.js')

async function sauvegarde(fichier) {
    let nouveauNom
    try {
        nouveauNom = await genereNom(fichier.file.originalname, PATH_IMAGE)
        fs.renameSync(CHEMIN_TEMP_UPLOAD+fichier.file.originalname, PATH_IMAGE+nouveauNom)
        await genereMiniature(PATH_IMAGE+nouveauNom, PATH_IMAGE+'miniatures/'+sansExtension(nouveauNom)+'.webp')
        const imRecue = new mediaBDD({name: nouveauNom, nomFichier: nouveauNom, taille: fichier.taille, hash: fichier.hash, type: 'image',
            nbUtilisation: -1, tags: fichier.tags, favori: false, source: fichier.source, favori: (fichier.favori === true), notes: fichier.notes})
        await imRecue.save()
        console.log('nouvelle image créée: '+nouveauNom);
        return imRecue   //document créé : son _id permet au front de cibler le nouveau média
    }
    catch(error) {
        console.log(error);
        if (nouveauNom) {
            try {
                //restitution : le média retourne au temp d'upload sous son nom d'origine, l'annexe partielle part
                if (fs.existsSync(PATH_IMAGE+nouveauNom)) fs.renameSync(PATH_IMAGE+nouveauNom, CHEMIN_TEMP_UPLOAD+fichier.file.originalname)
                const miniature = PATH_IMAGE+'miniatures/'+sansExtension(nouveauNom)+'.webp'
                if (fs.existsSync(miniature)) fs.unlinkSync(miniature)
            }
            catch(eRestitution) {
                console.log('RESTITUTION ÉCHOUÉE pour '+fichier.file.originalname+' : '+eRestitution.message+' — ORPHELIN SIGNÉ conservé dans '+PATH_IMAGE)
            }
        }
        return null
    }
}

async function supprime(fichier, id) {
    fs.copyFileSync(PATH_IMAGE+fichier, './poubelle/'+fichier)
    fs.unlinkSync(PATH_IMAGE+fichier)
    fs.unlinkSync(PATH_IMAGE+'miniatures/'+sansExtension(fichier)+'.webp')
    const media = await mediaBDD.findOneAndDelete({_id: id})   // récupère le document en le supprimant
    if (media !== null) await decrementeTagsMedia(media)       // il emporte ses tags, pas leurs points
}

module.exports = {
    sauvegarde:  sauvegarde,
    supprime: supprime
}